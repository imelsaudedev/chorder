import { planLabels } from "@/components/service/ServiceMediaView/planLabels";
import type { MediaFunctionItem } from "@/components/service/ServiceMediaView/useServiceMedia";
import { mediaOnlyKey, planEntryKeys } from "@/lib/media-keys";
import { entryTasks, mergeByFunction } from "@/lib/media-tasks";
import type { ClientService } from "@/prisma/models";
import type { ServiceMediaData } from "@/schemas/service-media";

/** A que tarefa (e onde) uma conversa pertence, para a central mostrar e ordenar como no culto. */
export type ConversationTarget = {
  taskText: string;
  fnName: string;
  color: string;
  /** Item do culto: título (e o aviso, nos avisos). */
  where: string;
  /** Posição na ordem do culto (pré-culto, roteiro, pós-culto, removidos do Roteiro). */
  order: number;
};

const NO_FUNCTION = { name: "Sem função", color: "#6b7280" };

/**
 * Tarefa → onde ela está, na ordem em que a aba Mídia mostra: pré-culto, itens do Roteiro (com os avisos logo
 * depois do item), pós-culto e, por último, o que foi removido do Roteiro.
 */
export function conversationTargets(
  plan: ClientService["plan"] | null | undefined,
  data: Pick<ServiceMediaData, "entries" | "labels" | "extras">,
  functions: MediaFunctionItem[],
  typeLabel?: (type: string) => string
): Map<string, ConversationTarget> {
  const fnById = new Map(functions.map((f) => [f.id, f]));
  const current = planLabels(plan, typeLabel);
  const describe = (label: { title: string; aviso: string } | undefined) =>
    label ? (label.aviso ? `${label.title}: ${label.aviso}` : label.title) : "";

  // Chaves na ordem do culto, com o "onde" de cada uma.
  const keys: [string, string][] = [];
  for (const item of data.extras?.pre ?? []) keys.push([mediaOnlyKey(item.id), item.title || "Pré-culto"]);
  for (const key of planEntryKeys(plan)) keys.push([key, describe(current[key])]);
  for (const item of data.extras?.pos ?? []) keys.push([mediaOnlyKey(item.id), item.title || "Pós-culto"]);
  const known = new Set(keys.map(([k]) => k));
  for (const key of Object.keys(data.entries ?? {})) {
    if (!known.has(key)) keys.push([key, `${describe(data.labels?.[key]) || "Item"} (removido do Roteiro)`]);
  }

  const out = new Map<string, ConversationTarget>();
  let order = 0;
  for (const [key, where] of keys) {
    for (const entry of mergeByFunction(data.entries?.[key] ?? [])) {
      const fn = fnById.get(entry.functionId) ?? NO_FUNCTION;
      for (const task of entryTasks(entry)) {
        out.set(task.id, { taskText: task.text || task.file, fnName: fn.name, color: fn.color, where, order: order++ });
      }
    }
  }
  return out;
}
