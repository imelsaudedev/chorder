"use client";

import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
import { conversationKey, type ConversationKind } from "@/lib/conversation-kinds";
import { withTotals, type ConversationPatch, type ConversationSummary, type ConversationsResponse } from "@/lib/conversations";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import useSWR, { useSWRConfig } from "swr";
import { INBOX_KEY } from "@/components/inbox/useInbox";

export const conversationsKey = (slug: string) => `/api/services/${slug}/conversations`;

const fetchConversations = async (url: string): Promise<ConversationsResponse | undefined> => {
  const res = await fetch(url);
  if (!res.ok) return undefined;
  return res.json();
};

/**
 * Resumo das conversas da liturgia para quem está vendo (dos tipos que a pessoa usa; cada conversa é tipo +
 * referência): o que tem novidade, o que está resolvido. Atualiza sozinho como o resto da liturgia (para após 30 min sem uso), porque o ícone fica no
 * cabeçalho em todas as abas. Marcar como lida, resolver e reabrir mudam a tela na hora e confirmam no servidor.
 */
export function useConversations(slug: string | null, enabled = true) {
  const key = enabled && slug ? conversationsKey(slug) : null;
  const { data, mutate, isLoading } = useSWR<ConversationsResponse | undefined>(key, fetchConversations);
  // Ler, resolver e reabrir também mudam a central única (o número do item Notificações da barra).
  const { mutate: mutateKey } = useSWRConfig();
  useAutoRevalidate((k) => k === key, { enabled: !!key });

  const byKey = useMemo(() => new Map((data?.conversations ?? []).map((c) => [conversationKey(c.kind, c.ref), c])), [data]);
  const get = useCallback((kind: ConversationKind, ref: string) => byKey.get(conversationKey(kind, ref)), [byKey]);

  const send = useCallback(
    async (patch: ConversationPatch, change: (c: ConversationSummary) => ConversationSummary, errorText: string) => {
      if (!key) return;
      const kind = patch.kind;
      const refs = new Set(patch.action === "read" ? patch.refs : [patch.ref]);
      const touches = (c: ConversationSummary) => c.kind === kind && refs.has(c.ref);
      await mutate(
        async (current) => {
          const res = await fetch(key, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
          if (!res.ok) throw new Error(errorText);
          void mutateKey(INBOX_KEY);
          return current;
        },
        {
          optimisticData: (current) => withTotals((current?.conversations ?? []).map((c) => (touches(c) ? change(c) : c))),
          rollbackOnError: true,
          populateCache: false,
          revalidate: true,
        }
      ).catch(() => toast.error(errorText));
    },
    [key, mutate, mutateKey]
  );

  const markRead = useCallback(
    (kind: ConversationKind, refs: string[]) => {
      const pending = refs.filter((r) => (get(kind, r)?.unread ?? 0) > 0);
      if (pending.length === 0) return;
      void send({ action: "read", kind, refs: pending }, (c) => ({ ...c, unread: 0 }), "Não foi possível marcar como lida.");
    },
    [get, send]
  );

  /** Marca como lidas todas as conversas com novidade (de todos os tipos). */
  const markAllRead = useCallback(() => {
    const byKind = new Map<ConversationKind, string[]>();
    for (const c of data?.conversations ?? []) {
      if (c.unread > 0) byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), c.ref]);
    }
    for (const [kind, refs] of byKind) markRead(kind, refs);
  }, [data, markRead]);

  const resolve = useCallback(
    (kind: ConversationKind, ref: string) =>
      send({ action: "resolve", kind, ref }, (c) => ({ ...c, resolved: { byName: "você", at: new Date().toISOString() } }), "Não foi possível resolver."),
    [send]
  );

  const reopen = useCallback(
    (kind: ConversationKind, ref: string) =>
      send({ action: "reopen", kind, ref }, (c) => ({ ...c, resolved: null }), "Não foi possível reabrir."),
    [send]
  );

  return {
    conversations: data?.conversations ?? [],
    /** Ainda sem a primeira resposta (para o esqueleto da lista). */
    loading: isLoading,
    /** A conversa (tipo + referência), se tiver comentários. */
    get,
    forYouUnread: data?.forYouUnread ?? 0,
    othersUnread: data?.othersUnread ?? 0,
    /** Revalida depois de comentar (o comentário reabre a conversa e muda a última mensagem). */
    refresh: () => mutate(),
    markRead,
    markAllRead,
    resolve,
    reopen,
  };
}
