import { MEDIA_COLORS, type MediaEntry, type MediaSeed, type MediaTask } from "@/schemas/service-media";

// Tarefas de uma ação da Mídia. Uma ação é o cartão de uma função num item (uma por
// função); as tarefas ficam em `entry.tasks`. `text`, `file`, `colors` e `done` da ação
// são o formato anterior, mantido como espelho para o código antigo (rollback).

const LEGACY_COLORS: ReadonlySet<string> = new Set(MEDIA_COLORS);

type LegacyFields = Pick<MediaEntry, "id" | "text" | "file" | "colors" | "done" | "tasks">;

/**
 * Tarefas da ação. Ação antiga (sem `tasks`) vale como uma tarefa com o texto, as cores, o arquivo e o ✓ dela;
 * sem texto nem arquivo, nenhuma.
 */
export function entryTasks(entry: LegacyFields): MediaTask[] {
  if (entry.tasks) return entry.tasks;
  const text = entry.text.trim();
  const file = entry.file.trim();
  if (!text && !file) return [];
  return [{ id: `${entry.id}-1`, text, colors: [...entry.colors], file, done: entry.done }];
}

/**
 * Espelho no formato antigo: texto das tarefas juntas, o primeiro arquivo, só as cores originais (sem meia/meia)
 * e ✓ quando todas estão feitas.
 */
export function legacyMirror(tasks: Pick<MediaTask, "text" | "colors" | "done" | "file">[], fallbackDone = false) {
  const text = tasks
    .map((t) => t.text.trim())
    .filter(Boolean)
    .join(" · ")
    .slice(0, 500);
  const file = (tasks.find((t) => t.file?.trim())?.file ?? "").trim().slice(0, 200);
  const colors = [...new Set(tasks.flatMap((t) => t.colors).filter((c) => LEGACY_COLORS.has(c)))] as MediaEntry["colors"];
  const done = tasks.length > 0 ? tasks.every((t) => t.done) : fallbackDone;
  return { text, file, colors, done };
}

/** A ação com estas tarefas, e o espelho antigo atualizado. */
export function withTasks<E extends MediaEntry>(entry: E, tasks: MediaTask[]): E & { tasks: MediaTask[] } {
  return { ...entry, tasks, ...legacyMirror(tasks, entry.done) };
}

/**
 * Um cartão por função: junta as ações da mesma função (as antigas, de antes do cartão único, ou as que caíram
 * juntas ao trocar de função) na primeira delas, com as tarefas na ordem em que estavam. As que já são únicas
 * voltam como estão.
 */
export function mergeByFunction(list: MediaEntry[]): MediaEntry[] {
  const out: MediaEntry[] = [];
  const index = new Map<number, number>();
  for (const entry of list) {
    const at = index.get(entry.functionId);
    if (at === undefined) {
      index.set(entry.functionId, out.length);
      out.push(entry);
      continue;
    }
    const first = out[at];
    out[at] = withTasks(first, [...entryTasks(first), ...entryTasks(entry)]);
  }
  return out;
}

/** Feitas e total, para o "2/3" do cartão. */
export function taskProgress(tasks: Pick<MediaTask, "done">[]) {
  return { done: tasks.filter((t) => t.done).length, total: tasks.length };
}

/** Move um item de `from` para `to` (índices de "tirar e inserir"). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export type SeedTask = { text: string; colors: string[]; file: string };

/** Tarefas de uma ação pré-salva num modelo; a antiga (sem `tasks`) vale como uma. */
export function seedTasks(seed: Pick<MediaSeed, "text" | "colors" | "tasks" | "file">): SeedTask[] {
  if (seed.tasks) return seed.tasks.map((t) => ({ text: t.text, colors: t.colors, file: t.file ?? "" }));
  const text = seed.text.trim();
  const file = (seed.file ?? "").trim();
  return text || file ? [{ text, colors: [...(seed.colors ?? [])], file }] : [];
}

/**
 * Colar tarefas copiadas de outro cartão (menu "Copiar" / "Colar" do cartão): entram no fim, **sem ✓** (o que foi
 * feito num momento não vale para o outro) e com ids novos (a conversa da original não vem junto). Tarefa igual a
 * uma que o cartão já tem (mesmo texto e arquivo) não entra de novo, então colar duas vezes não duplica. Se a
 * função do cartão não usa cores, as cores saem, como ao trocar a função na gaveta.
 */
export function pasteTasks(
  target: readonly MediaTask[],
  copied: readonly MediaTask[],
  { usesColors, newId = () => crypto.randomUUID() }: { usesColors: boolean; newId?: () => string }
): { tasks: MediaTask[]; added: MediaTask[] } {
  const same = (a: Pick<MediaTask, "text" | "file">, b: Pick<MediaTask, "text" | "file">) =>
    a.text.trim() === b.text.trim() && (a.file ?? "").trim() === (b.file ?? "").trim();
  const added: MediaTask[] = [];
  for (const t of copied) {
    if ([...target, ...added].some((x) => same(x, t))) continue;
    added.push({ ...t, id: newId(), done: false, colors: usesColors ? [...t.colors] : [] });
  }
  return { tasks: [...target, ...added], added };
}

/** Tarefa já escrita na liturgia, oferecida como sugestão ao digitar uma tarefa nova (com de onde veio). */
export type TaskSuggestion = { text: string; colors: string[]; file: string; functionId: number; where: string };

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * Sugestões para o que está sendo digitado: tarefas que contêm o texto (sem diferenciar acento e maiúscula), a
 * partir de 2 letras. Primeiro as da mesma função, depois as que começam pelo texto, e no resto a ordem recebida.
 * Com o campo vazio, as tarefas da função escolhida (para reaproveitar sem digitar). Tarefas iguais (texto,
 * arquivo e cores) aparecem uma vez só; a que já é exatamente o texto digitado não aparece.
 */
export function taskSuggestions(
  pool: TaskSuggestion[],
  query: string,
  { functionId, limit = 5 }: { functionId: number | null; limit?: number }
): TaskSuggestion[] {
  const q = fold(query);
  if (q.length === 1 || (q.length === 0 && functionId === null)) return [];
  const seen = new Set<string>();
  const found: { s: TaskSuggestion; i: number; same: boolean; starts: boolean }[] = [];
  pool.forEach((s, i) => {
    const t = fold(s.text);
    if (q === "" ? s.functionId !== functionId : !t.includes(q) || t === q) return;
    const key = `${t}|${fold(s.file)}|${[...s.colors].sort().join(",")}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ s, i, same: s.functionId === functionId, starts: t.startsWith(q) });
  });
  found.sort((a, b) => Number(b.same) - Number(a.same) || Number(b.starts) - Number(a.starts) || a.i - b.i);
  return found.slice(0, limit).map((f) => f.s);
}
