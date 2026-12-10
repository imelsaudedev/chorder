"use client";

import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
import { withTotals, type ConversationPatch, type ConversationSummary, type ConversationsResponse } from "@/lib/conversations";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import useSWR from "swr";

export const conversationsKey = (slug: string) => `/api/services/${slug}/conversations`;

const fetchConversations = async (url: string): Promise<ConversationsResponse | undefined> => {
  const res = await fetch(url);
  if (!res.ok) return undefined;
  return res.json();
};

/**
 * Resumo das conversas da liturgia para quem está vendo (só Mídia e Admin): o que tem novidade, o que está
 * resolvido. Atualiza sozinho como o resto da liturgia (para após 30 min sem uso), porque o ícone fica no
 * cabeçalho em todas as abas. Marcar como lida, resolver e reabrir mudam a tela na hora e confirmam no servidor.
 */
export function useConversations(slug: string | null, enabled = true) {
  const key = enabled && slug ? conversationsKey(slug) : null;
  const { data, mutate, isLoading } = useSWR<ConversationsResponse | undefined>(key, fetchConversations);
  useAutoRevalidate((k) => k === key, { enabled: !!key });

  const byRef = useMemo(() => new Map((data?.conversations ?? []).map((c) => [c.ref, c])), [data]);

  const send = useCallback(
    async (patch: ConversationPatch, change: (c: ConversationSummary) => ConversationSummary, errorText: string) => {
      if (!key) return;
      const refs = new Set(patch.action === "read" ? patch.refs : [patch.ref]);
      await mutate(
        async (current) => {
          const res = await fetch(key, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
          if (!res.ok) throw new Error(errorText);
          return current;
        },
        {
          optimisticData: (current) => withTotals((current?.conversations ?? []).map((c) => (refs.has(c.ref) ? change(c) : c))),
          rollbackOnError: true,
          populateCache: false,
          revalidate: true,
        }
      ).catch(() => toast.error(errorText));
    },
    [key, mutate]
  );

  const markRead = useCallback(
    (refs: string[]) => {
      const pending = refs.filter((r) => (byRef.get(r)?.unread ?? 0) > 0);
      if (pending.length === 0) return;
      void send({ action: "read", refs: pending }, (c) => ({ ...c, unread: 0 }), "Não foi possível marcar como lida.");
    },
    [byRef, send]
  );

  const resolve = useCallback(
    (ref: string) =>
      send({ action: "resolve", ref }, (c) => ({ ...c, resolved: { byName: "você", at: new Date().toISOString() } }), "Não foi possível resolver."),
    [send]
  );

  const reopen = useCallback(
    (ref: string) => send({ action: "reopen", ref }, (c) => ({ ...c, resolved: null }), "Não foi possível reabrir."),
    [send]
  );

  return {
    conversations: data?.conversations ?? [],
    /** Ainda sem a primeira resposta (para o esqueleto da lista). */
    loading: isLoading,
    byRef,
    forYouUnread: data?.forYouUnread ?? 0,
    othersUnread: data?.othersUnread ?? 0,
    /** Revalida depois de comentar (o comentário reabre a conversa e muda a última mensagem). */
    refresh: () => mutate(),
    markRead,
    resolve,
    reopen,
  };
}
