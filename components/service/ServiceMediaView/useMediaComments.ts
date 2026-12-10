"use client";

import type { MediaCommentView } from "@/lib/media-comments";
import { useCallback } from "react";
import { toast } from "sonner";
import useSWR, { useSWRConfig } from "swr";
import { conversationsKey } from "@/components/service/conversations/useConversations";

const fetchComments = async (url: string): Promise<MediaCommentView[]> => {
  const res = await fetch(url);
  if (!res.ok) return [];
  const body = await res.json();
  return Array.isArray(body) ? body : [];
};

/** Comentários das tarefas da aba Mídia de uma liturgia (só Mídia e Admin), atualizando como a própria aba. */
export function useMediaComments(slug: string | null, enabled = true) {
  const key = enabled && slug ? `/api/services/${slug}/media/comments` : null;
  const { data, mutate } = useSWR<MediaCommentView[]>(key, fetchComments, { refreshInterval: 20_000 });
  const { mutate: mutateKey } = useSWRConfig();

  const add = useCallback(
    async (taskId: string, body: string): Promise<boolean> => {
      if (!key) return false;
      const res = await fetch(key, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId, body }) });
      if (!res.ok) {
        toast.error("Não foi possível enviar o comentário.");
        return false;
      }
      const created = (await res.json()) as MediaCommentView;
      await mutate((list = []) => [...list, created], { revalidate: false });
      // Comentar reabre a conversa e muda a última mensagem da central.
      if (slug) void mutateKey(conversationsKey(slug));
      return true;
    },
    [key, mutate, mutateKey, slug]
  );

  const edit = useCallback(
    async (id: number, body: string): Promise<boolean> => {
      if (!key) return false;
      const res = await fetch(`${key}/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
      if (!res.ok) {
        toast.error("Não foi possível salvar o comentário.");
        return false;
      }
      const updated = (await res.json()) as MediaCommentView;
      await mutate((list = []) => list.map((c) => (c.id === id ? updated : c)), { revalidate: false });
      return true;
    },
    [key, mutate]
  );

  const remove = useCallback(
    async (id: number): Promise<boolean> => {
      if (!key) return false;
      const res = await fetch(`${key}/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Não foi possível apagar o comentário.");
        return false;
      }
      await mutate((list = []) => list.filter((c) => c.id !== id), { revalidate: false });
      return true;
    },
    [key, mutate]
  );

  return { comments: Array.isArray(data) ? data : [], add, edit, remove };
}
