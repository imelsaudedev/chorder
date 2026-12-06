import { MEDIA_COLORS, type MediaEntry, type MediaSeed, type MediaTask } from "@/schemas/service-media";

// Tarefas de uma ação da Mídia. O formato atual é `entry.tasks`; `text`, `colors` e `done`
// da ação são o formato anterior, mantido como espelho para o código antigo (rollback).

const LEGACY_COLORS: ReadonlySet<string> = new Set(MEDIA_COLORS);

/** Tarefas da ação; ação antiga (sem `tasks`) vale como uma tarefa com o texto e as cores dela. */
export function entryTasks(entry: Pick<MediaEntry, "id" | "text" | "colors" | "done" | "tasks">): MediaTask[] {
  if (entry.tasks) return entry.tasks;
  const text = entry.text.trim();
  return text ? [{ id: `${entry.id}-1`, text, colors: [...entry.colors], done: entry.done }] : [];
}

/**
 * Espelho no formato antigo: texto das tarefas juntas, só as cores originais (sem meia/meia) e ✓ quando todas
 * estão feitas (sem tarefas, vale o ✓ da própria ação, a de só arquivo).
 */
export function legacyMirror(tasks: Pick<MediaTask, "text" | "colors" | "done">[], fallbackDone = false) {
  const text = tasks
    .map((t) => t.text.trim())
    .filter(Boolean)
    .join(" · ")
    .slice(0, 500);
  const colors = [...new Set(tasks.flatMap((t) => t.colors).filter((c) => LEGACY_COLORS.has(c)))] as MediaEntry["colors"];
  const done = tasks.length > 0 ? tasks.every((t) => t.done) : fallbackDone;
  return { text, colors, done };
}

/** A ação com estas tarefas, e o espelho antigo atualizado. */
export function withTasks<E extends MediaEntry>(entry: E, tasks: MediaTask[]): E & { tasks: MediaTask[] } {
  return { ...entry, tasks, ...legacyMirror(tasks, entry.done) };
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

/** Tarefas de uma ação pré-salva num modelo; a antiga (sem `tasks`) vale como uma. */
export function seedTasks(seed: Pick<MediaSeed, "text" | "colors" | "tasks">): { text: string; colors: string[] }[] {
  if (seed.tasks) return seed.tasks;
  const text = seed.text.trim();
  return text ? [{ text, colors: [...(seed.colors ?? [])] }] : [];
}
