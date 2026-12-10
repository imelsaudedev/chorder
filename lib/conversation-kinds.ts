import { canEditServiceMedia, hasRole } from "@/lib/permissions";
import type { UserRole } from "@prisma/client";
import { z } from "zod";

// Tipos de conversa da liturgia. Cada conversa é `kind` + `ref` (a referência dentro do tipo) nos comentários
// (`MediaComment.kind`/`taskId`), no estado (`ConversationState`) e nas leituras (`ConversationRead`). Tipo novo =
// entrada nova aqui (quem usa) e, no servidor, quais referências ainda existem (`app/api/.../conversations`).
// Texto, não enum do banco: tipo novo não precisa de migration, e o código anterior (num rollback) só não o mostra.

/** Conversa presa a uma tarefa da aba Mídia (`ref` = id da tarefa). */
export const MEDIA_TASK = "media-task";

/**
 * Conversa presa a um bloco da cifra de uma música da liturgia (`ref` = `<arranjo da liturgia>:<uid do bloco>`, ver
 * `songBlockRef`). O uid acompanha o bloco entre salvamentos (`SongUnit.uid`).
 */
export const SONG_BLOCK = "song-block";

export const CONVERSATION_KINDS = {
  [MEDIA_TASK]: {
    /** Mídia e Admin, como a aba Mídia. */
    canUse: (roles: readonly UserRole[] | null | undefined) => canEditServiceMedia(roles),
  },
  [SONG_BLOCK]: {
    /** Louvor, Mídia e Admin (decisão de 10/12/2026). */
    canUse: (roles: readonly UserRole[] | null | undefined) => canEditServiceMedia(roles) || hasRole(roles, "WORSHIP"),
  },
} as const;

export type ConversationKind = keyof typeof CONVERSATION_KINDS;

const KIND_VALUES = Object.keys(CONVERSATION_KINDS) as [ConversationKind, ...ConversationKind[]];

/** Tipo vindo de fora; ausente vale como Mídia (abas abertas antes de existir o tipo). Só no servidor. */
export const conversationKindSchema = z.enum(KIND_VALUES).default(MEDIA_TASK);

export function isConversationKind(value: unknown): value is ConversationKind {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CONVERSATION_KINDS, value);
}

/** Os tipos de conversa que a pessoa usa (vê, escreve, resolve). */
export function usableKinds(roles: readonly UserRole[] | null | undefined): ConversationKind[] {
  return KIND_VALUES.filter((kind) => CONVERSATION_KINDS[kind].canUse(roles));
}

/** Referência da conversa de um bloco: o arranjo (a cópia da liturgia) e o uid do bloco. */
export const songBlockRef = (arrangementId: number, uid: string) => `${arrangementId}:${uid}`;

/** Identidade da conversa numa só chave (mapas e listas da tela). */
export const conversationKey = (kind: string, ref: string) => `${kind}|${ref}`;
