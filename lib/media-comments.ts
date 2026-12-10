import { conversationKindSchema, type ConversationKind } from "@/lib/conversation-kinds";
import { z } from "zod";

// Comentários de uma conversa da liturgia (hoje, as tarefas da Mídia; tipos em `lib/conversation-kinds.ts`). Tabela
// própria (`MediaComment`): o autor vem do login e comentar não mexe na camada da Mídia. A referência da conversa
// segue com o nome `taskId` (do banco e da API), para abas abertas antes dos tipos continuarem comentando.

export const COMMENT_MAX = 2000;

export const newCommentSchema = z.object({
  kind: conversationKindSchema,
  /** Referência da conversa dentro do tipo (na Mídia, o id da tarefa). */
  taskId: z.string().min(1).max(100),
  body: z.string().trim().min(1, "Escreva o comentário").max(COMMENT_MAX),
});

export const editCommentSchema = z.object({
  body: z.string().trim().min(1, "Escreva o comentário").max(COMMENT_MAX),
});

/** Como a API devolve um comentário. */
export type MediaCommentView = {
  id: number;
  kind: ConversationKind;
  taskId: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  author: { id: string | null; name: string; image: string | null };
  /** Quem está vendo escreveu: pode editar e apagar. */
  mine: boolean;
  /** Pode apagar: quem escreveu ou o Admin. */
  canDelete: boolean;
};

type Row = {
  id: number;
  kind: string;
  taskId: string;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
  authorId: string | null;
  authorName: string;
  author: { name: string | null; image: string | null } | null;
};

/** Linha do banco → o que a tela recebe. Nome e foto atuais da conta; sem conta, o nome guardado. */
export function toCommentView(row: Row, viewer: { userId: string; isAdmin: boolean }): MediaCommentView {
  const mine = row.authorId !== null && row.authorId === viewer.userId;
  return {
    id: row.id,
    kind: row.kind as ConversationKind,
    taskId: row.taskId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    author: { id: row.authorId, name: row.author?.name || row.authorName, image: row.author?.image ?? null },
    mine,
    canDelete: mine || viewer.isAdmin,
  };
}

const two = (n: number) => String(n).padStart(2, "0");

/** "hoje, 21:10", "ontem, 21:32" ou "12/11, 19:05" (no fuso do aparelho). */
export function formatCommentTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return `hoje, ${time}`;
  if (diff === 1) return `ontem, ${time}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}, ${time}`;
}

/** Quantos comentários cada tarefa tem. */
export function countByTask(comments: Pick<MediaCommentView, "taskId">[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of comments) out[c.taskId] = (out[c.taskId] ?? 0) + 1;
  return out;
}

/** Minutos em que comentários seguidos da mesma pessoa aparecem juntos, sem repetir foto e nome. */
export const COMMENT_GROUP_MINUTES = 5;

/** O comentário continua o anterior (mesma pessoa, poucos minutos depois): a tela não repete foto e nome. */
export function continuesPrevious(prev: MediaCommentView | undefined, cur: MediaCommentView): boolean {
  if (!prev) return false;
  const sameAuthor = prev.author.id !== null ? prev.author.id === cur.author.id : prev.author.name === cur.author.name;
  const gap = new Date(cur.createdAt).getTime() - new Date(prev.createdAt).getTime();
  return sameAuthor && gap >= 0 && gap <= COMMENT_GROUP_MINUTES * 60_000;
}
