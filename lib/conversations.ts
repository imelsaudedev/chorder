import { entryTasks } from "@/lib/media-tasks";
import type { ServiceMediaData } from "@/schemas/service-media";
import { z } from "zod";

// Conversas da liturgia: hoje, os comentários de cada tarefa da aba Mídia. Quem comentou numa conversa participa
// dela e vê como novidade o que outras pessoas escreverem depois da última vez que a abriu. Resolver é separado do
// ✓ da tarefa; comentário novo reabre. Estado e leituras ficam em `ConversationState`/`ConversationRead`,
// identificados por `kind` + `ref`, para valer depois também para o Roteiro e as Cifras.

/** Conversa presa a uma tarefa da Mídia (`ref` = id da tarefa). */
export const MEDIA_TASK = "media-task";

export const conversationPatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), refs: z.array(z.string().min(1).max(64)).min(1).max(500) }),
  z.object({ action: z.literal("resolve"), ref: z.string().min(1).max(64) }),
  z.object({ action: z.literal("reopen"), ref: z.string().min(1).max(64) }),
]);
export type ConversationPatch = z.infer<typeof conversationPatchSchema>;

export type ConversationSummary = {
  ref: string;
  count: number;
  /** Quando foi o último comentário (ISO). */
  lastAt: string;
  last: { authorName: string; body: string };
  /** Quem está vendo comentou nesta conversa. */
  participating: boolean;
  /** Comentários de outras pessoas depois da última leitura de quem está vendo. */
  unread: number;
  resolved: { byName: string; at: string } | null;
};

export type ConversationsResponse = {
  conversations: ConversationSummary[];
  /** Conversas de que a pessoa participa com novidade (o número do ícone). */
  forYouUnread: number;
  /** Conversas só de outras pessoas com novidade (o ponto do ícone). */
  othersUnread: number;
};

/** Ids de todas as tarefas que existem na camada da Mídia (itens, pré e pós-culto e "Removidos do Roteiro"). */
export function activeMediaTaskIds(data: Pick<ServiceMediaData, "entries">): Set<string> {
  const ids = new Set<string>();
  for (const list of Object.values(data.entries ?? {})) {
    for (const entry of list ?? []) for (const task of entryTasks(entry)) ids.add(task.id);
  }
  return ids;
}

type CommentLike = {
  taskId: string;
  body: string;
  createdAt: Date;
  authorId: string | null;
  authorName: string;
  author?: { name: string | null } | null;
};
type StateLike = { ref: string; resolvedAt: Date | null; resolvedByName: string | null; resolvedBy?: { name: string | null } | null };
type ReadLike = { ref: string; readAt: Date };

/**
 * Resumo das conversas de uma liturgia para quem está vendo: só as das tarefas que ainda existem (tarefa removida
 * esconde a conversa, como na tela), da mais recente para a mais antiga.
 */
export function summarizeConversations({
  comments,
  states,
  reads,
  activeRefs,
  viewerId,
}: {
  comments: CommentLike[];
  states: StateLike[];
  reads: ReadLike[];
  activeRefs: ReadonlySet<string>;
  viewerId: string;
}): ConversationsResponse {
  const byRef = new Map<string, CommentLike[]>();
  for (const c of comments) {
    if (!activeRefs.has(c.taskId)) continue;
    const list = byRef.get(c.taskId) ?? [];
    list.push(c);
    byRef.set(c.taskId, list);
  }
  const stateOf = new Map(states.map((s) => [s.ref, s]));
  const readOf = new Map(reads.map((r) => [r.ref, r.readAt.getTime()]));

  const conversations: ConversationSummary[] = [];
  for (const [ref, list] of byRef) {
    list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const last = list[list.length - 1];
    const readAt = readOf.get(ref) ?? -Infinity;
    const state = stateOf.get(ref);
    conversations.push({
      ref,
      count: list.length,
      lastAt: last.createdAt.toISOString(),
      last: { authorName: last.author?.name || last.authorName, body: last.body },
      participating: list.some((c) => c.authorId !== null && c.authorId === viewerId),
      unread: list.filter((c) => c.authorId !== viewerId && c.createdAt.getTime() > readAt).length,
      resolved: state?.resolvedAt
        ? { byName: state.resolvedBy?.name || state.resolvedByName || "Alguém", at: state.resolvedAt.toISOString() }
        : null,
    });
  }
  conversations.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return withTotals(conversations);
}

/** Lista com os totais do ícone recalculados (também usado pela tela ao marcar como lida antes da resposta). */
export function withTotals(conversations: ConversationSummary[]): ConversationsResponse {
  return {
    conversations,
    forYouUnread: conversations.filter((c) => c.participating && c.unread > 0).length,
    othersUnread: conversations.filter((c) => !c.participating && c.unread > 0).length,
  };
}

/** Estado do balão de uma tarefa: com novidade para quem participa (azul), resolvida (vazado) ou normal. */
export function bubbleState(summary: ConversationSummary | undefined): "normal" | "new" | "resolved" {
  if (!summary) return "normal";
  if (summary.resolved) return "resolved";
  return summary.participating && summary.unread > 0 ? "new" : "normal";
}
