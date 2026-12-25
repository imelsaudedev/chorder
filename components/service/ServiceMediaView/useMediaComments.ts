"use client";

import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
import { MEDIA_TASK, type ConversationKind } from "@/lib/conversation-kinds";
import type { MediaCommentView } from "@/lib/media-comments";
import { useCallback } from "react";
import { toast } from "sonner";
import useSWR, { useSWRConfig } from "swr";
import { conversationsKey } from "@/components/service/conversations/useConversations";
import { INBOX_KEY } from "@/components/inbox/useInbox";

const fetchComments = async (url: string): Promise<MediaCommentView[]> => {
  const res = await fetch(url);
  if (!res.ok) return [];
  const body = await res.json();
  return Array.isArray(body) ? body : [];
};

/**
 * Comentários das conversas de um tipo numa liturgia (por padrão, as tarefas da aba Mídia), atualizando como a
 * própria aba. `taskId` de cada comentário é a referência da conversa dentro do tipo.
 */
export function useMediaComments(slug: string | null, enabled = true, kind: ConversationKind = MEDIA_TASK) {
  const base = enabled && slug ? `/api/services/${slug}/media/comments` : null;
  const key = base && `${base}?kind=${kind}`;
  const { data, mutate } = useSWR<MediaCommentView[]>(key, fetchComments);
  useAutoRevalidate((k) => k === key, { enabled: !!key });
  const { mutate: mutateKey } = useSWRConfig();

  const add = useCallback(
    async (taskId: string, body: string): Promise<boolean> => {
      if (!base) return false;
      const res = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, taskId, body }) });
      if (!res.ok) {
        toast.error("Não foi possível enviar o comentário.");
        return false;
      }
      const created = (await res.json()) as MediaCommentView;
      await mutate((list = []) => [...list, created], { revalidate: false });
      // Comentar reabre a conversa e muda a última mensagem da central.
      if (slug) void mutateKey(conversationsKey(slug));
      void mutateKey(INBOX_KEY);
      return true;
    },
    [base, kind, mutate, mutateKey, slug]
  );

  const edit = useCallback(
    async (id: number, body: string): Promise<boolean> => {
      if (!base) return false;
      const res = await fetch(`${base}/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
      if (!res.ok) {
        toast.error("Não foi possível salvar o comentário.");
        return false;
      }
      const updated = (await res.json()) as MediaCommentView;
      await mutate((list = []) => list.map((c) => (c.id === id ? updated : c)), { revalidate: false });
      return true;
    },
    [base, mutate]
  );

  const remove = useCallback(
    async (id: number): Promise<boolean> => {
      if (!base) return false;
      const res = await fetch(`${base}/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Não foi possível apagar o comentário.");
        return false;
      }
      await mutate((list = []) => list.filter((c) => c.id !== id), { revalidate: false });
      return true;
    },
    [base, mutate]
  );

  return { comments: Array.isArray(data) ? data : [], add, edit, remove };
}
