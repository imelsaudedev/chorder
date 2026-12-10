import { canEditServiceMedia } from "@/lib/permissions";
import type { UserRole } from "@prisma/client";
import { z } from "zod";

// Tipos de conversa da liturgia. Cada conversa é `kind` + `ref` (a referência dentro do tipo) nos comentários
// (`MediaComment.kind`/`taskId`), no estado (`ConversationState`) e nas leituras (`ConversationRead`). Tipo novo =
// entrada nova aqui (quem usa) e, no servidor, quais referências ainda existem (`app/api/.../conversations`).
// Texto, não enum do banco: tipo novo não precisa de migration, e o código anterior (num rollback) só não o mostra.

/** Conversa presa a uma tarefa da aba Mídia (`ref` = id da tarefa). */
export const MEDIA_TASK = "media-task";

export const CONVERSATION_KINDS = {
  [MEDIA_TASK]: {
    /** Mídia e Admin, como a aba Mídia. */
    canUse: (roles: readonly UserRole[] | null | undefined) => canEditServiceMedia(roles),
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

/** Identidade da conversa numa só chave (mapas e listas da tela). */
export const conversationKey = (kind: string, ref: string) => `${kind}|${ref}`;
