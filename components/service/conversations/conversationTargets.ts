import { planLabels } from "@/components/service/ServiceMediaView/planLabels";
import type { MediaFunctionItem } from "@/components/service/ServiceMediaView/useServiceMedia";
import { songDisplayTitle } from "@/components/service/ServicePlanEditor/unitSummary";
import { unitColorClasses } from "@/components/song/unit-colors";
import { computeUnitTypeNumbers } from "@/components/song/unit-numbering";
import { conversationKey, MEDIA_TASK, SONG_BLOCK, songBlockRef } from "@/lib/conversation-kinds";
import { mediaOnlyKey, planEntryKeys } from "@/lib/media-keys";
import { entryTasks, mergeByFunction } from "@/lib/media-tasks";
import type { ClientService } from "@/prisma/models";
import type { ServiceMediaData } from "@/schemas/service-media";

/**
 * De que trata uma conversa, para a central mostrar e ordenar como no culto. Cada tipo de conversa monta o seu
 * (`conversationKey(tipo, ref)` → alvo); por ora, as tarefas da Mídia.
 */
export type ConversationTarget = {
  /** O que a pessoa reconhece (na Mídia, o texto da tarefa). */
  title: string;
  /** De onde é, em uma linha (na Mídia, a função e o item do culto). */
  subtitle: string;
  /** Cor do marcador (na Mídia, a da função, em hex) ou, no lugar, uma classe (nos blocos, a cor do tipo). */
  color: string;
  dotClassName?: string;
  /** Posição na ordem do culto (pré-culto, roteiro, pós-culto, removidos do Roteiro). */
  order: number;
};

/** Título quando a conversa não tem alvo conhecido (a tela ainda carregando, por exemplo). */
export const FALLBACK_TITLE: Record<string, string> = { [MEDIA_TASK]: "Tarefa", [SONG_BLOCK]: "Bloco da cifra" };

/** Blocos vêm depois das tarefas na ordem de "Abertas" e "Resolvidas" (cada grupo na ordem do culto). */
const SONG_BLOCK_ORDER_BASE = 1_000_000;

/** Primeira linha de letra do bloco (sem acordes nem diretivas), para reconhecer o bloco na central. */
export function firstLyricLine(content: string): string {
  for (const raw of content.split("\n")) {
    const line = raw
      .replace(/\{[^}]*\}/g, "")
      .replace(/\[[^\]]*\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (line) return line;
  }
  return "";
}

/**
 * Conversas dos blocos das cifras → de que tratam: título = o bloco e a primeira linha ("Verso 2: Ao sentar, ao
 * levantar"), detalhe = a música, cor = a do tipo do bloco. Na ordem das músicas e dos blocos no culto.
 */
export function songBlockTargets(
  service: Pick<ClientService, "units"> | null | undefined,
  typeLabel: (type: string) => string
): Map<string, ConversationTarget> {
  const out = new Map<string, ConversationTarget>();
  let order = SONG_BLOCK_ORDER_BASE;
  for (const unit of service?.units ?? []) {
    const arrangement = unit?.type === "SONG" ? unit.arrangement : null;
    if (!arrangement?.id) continue;
    const blocks = arrangement.units ?? [];
    const numbers = computeUnitTypeNumbers(blocks.map((b) => b.type));
    const song = songDisplayTitle(unit) || "Música";
    blocks.forEach((block, i) => {
      if (!block.uid) return;
      const name = `${typeLabel(block.type)} ${numbers[i]}`;
      const line = firstLyricLine(block.content ?? "");
      out.set(conversationKey(SONG_BLOCK, songBlockRef(arrangement.id!, block.uid)), {
        title: line ? `${name}: ${line}` : name,
        subtitle: `Cifras · ${song}`,
        color: "",
        dotClassName: unitColorClasses[block.type].circleBackground,
        order: order++,
      });
    });
  }
  return out;
}

const NO_FUNCTION = { name: "Sem função", color: "#6b7280" };

/**
 * Conversas das tarefas da Mídia → de que tratam, na ordem em que a aba Mídia mostra: pré-culto, itens do Roteiro
 * (com os avisos logo depois do item), pós-culto e, por último, o que foi removido do Roteiro.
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
        out.set(conversationKey(MEDIA_TASK, task.id), {
          title: task.text || task.file,
          subtitle: where ? `${fn.name} · ${where}` : fn.name,
          color: fn.color,
          order: order++,
        });
      }
    }
  }
  return out;
}
