"use client";

import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
import type { InboxResponse } from "@/lib/inbox-server";
import useSWR from "swr";

export const INBOX_KEY = "/api/inbox";
/** A barra consulta com menos frequência que a liturgia aberta: o número muda devagar e cada consulta acorda o banco. */
const INBOX_INTERVAL_MS = 60_000;

const fetchInbox = async (url: string): Promise<InboxResponse | undefined> => {
  const res = await fetch(url);
  if (!res.ok) return undefined;
  return res.json();
};

/**
 * Central única de notificações (conversas de que a pessoa participa + notificações do Admin). O item da barra e a
 * página dividem a mesma consulta. Atualiza a cada minuto com a aba visível e para após 30 min sem uso.
 */
export function useInbox(enabled = true) {
  const key = enabled ? INBOX_KEY : null;
  const { data, isLoading, mutate } = useSWR<InboxResponse | undefined>(key, fetchInbox);
  useAutoRevalidate((k) => k === key, { enabled: !!key, intervalMs: INBOX_INTERVAL_MS });
  return {
    conversations: data?.conversations ?? [],
    admin: data?.admin ?? null,
    unreadCount: data?.unreadCount ?? 0,
    loading: isLoading,
    refresh: () => mutate(),
  };
}
