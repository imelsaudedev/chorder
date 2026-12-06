import { entryTasks, legacyMirror, mergeByFunction, seedTasks, withTasks } from "@/lib/media-tasks";
import { readTemplateMedia } from "@/lib/template-utils";
import { serviceMediaDataSchema, type MediaSeed, type ServiceMediaData } from "@/schemas/service-media";

// Conversão dos dados já salvos da Mídia para o formato de tarefas, um cartão por função em cada item (ex.: os
// vários cartões de MIC de um item viram tarefas de um cartão MIC). É o mesmo que a aba faria na primeira
// gravação; aqui roda de uma vez, no deploy (`prisma/seed/migrate-media-tasks.ts`), com backup antes.

/** Motivo gravado no backup (e usado para restaurar). */
export const MEDIA_TASKS_BACKUP_REASON = "midia-tarefas-por-funcao-2026-12";

/** Camada da Mídia de um culto no formato novo; `changed` diz se algo mudou. `null` se o dado não é válido. */
export function migrateServiceMediaData(raw: unknown): { data: ServiceMediaData; changed: boolean } | null {
  const parsed = serviceMediaDataSchema.safeParse(raw);
  if (!parsed.success) return null;
  const before = parsed.data;
  const entries: ServiceMediaData["entries"] = {};
  for (const [key, list] of Object.entries(before.entries)) {
    entries[key] = mergeByFunction(list).map((e) => (e.tasks ? e : withTasks(e, entryTasks(e))));
  }
  const data = { ...before, entries };
  return { data, changed: JSON.stringify(data.entries) !== JSON.stringify(before.entries) };
}

/** Ações pré-salvas de um item do modelo: uma por função, com tarefas (e o espelho antigo). */
export function migrateTemplateSeeds(seeds: MediaSeed[]): MediaSeed[] {
  const order: number[] = [];
  const byFunction = new Map<number, ReturnType<typeof seedTasks>>();
  for (const seed of seeds) {
    if (!byFunction.has(seed.functionId)) {
      order.push(seed.functionId);
      byFunction.set(seed.functionId, []);
    }
    byFunction.get(seed.functionId)!.push(...seedTasks(seed));
  }
  return order.map((functionId) => {
    const tasks = byFunction.get(functionId)!;
    const { text, file, colors } = legacyMirror(tasks.map((t) => ({ ...t, done: false })));
    return { functionId, tasks, text, file, colors };
  });
}

type RawTemplate = { sections?: { units?: Record<string, unknown>[] }[] } & Record<string, unknown>;

/** Itens de um modelo (`ServiceTemplate.items`) com as ações da Mídia no formato novo. */
export function migrateTemplateItems(raw: unknown): { items: unknown; changed: boolean } {
  const items = raw as RawTemplate | null;
  if (!items || typeof items !== "object" || !Array.isArray(items.sections)) return { items: raw, changed: false };
  let changed = false;
  const sections = items.sections.map((section) => {
    if (!Array.isArray(section?.units)) return section;
    return {
      ...section,
      units: section.units.map((unit) => {
        if (!Array.isArray(unit?.media) || unit.media.length === 0) return unit;
        const media = migrateTemplateSeeds(readTemplateMedia(unit.media));
        if (JSON.stringify(media) === JSON.stringify(unit.media)) return unit;
        changed = true;
        return { ...unit, media };
      }),
    };
  });
  return { items: changed ? { ...items, sections } : raw, changed };
}
