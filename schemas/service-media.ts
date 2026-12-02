import { z } from "zod";

/** Cores das bolinhas das funções que usam cores (ex.: Luzes). */
export const MEDIA_COLORS = [
  "roxo",
  "vermelho",
  "azul",
  "verde",
  "ambar",
  "rosa",
  "branco",
] as const;

export const mediaEntrySchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["note", "file"]),
  functionId: z.number().int(),
  text: z.string().max(500),
  colors: z.array(z.enum(MEDIA_COLORS)).max(MEDIA_COLORS.length),
  done: z.boolean(),
});

export const mediaCrewMemberSchema = z.object({
  functionId: z.number().int(),
  userId: z.string().nullable(),
  name: z.string().min(1).max(120),
});

export const serviceMediaDataSchema = z.object({
  // chave = clientId do item do roteiro
  entries: z.record(z.string(), z.array(mediaEntrySchema).max(50)),
  crew: z.array(mediaCrewMemberSchema).max(60),
});

/** Corpo do PUT: os dados e o `updatedAt` lido (trava otimista; null = ainda não existia). */
export const serviceMediaPutSchema = z.object({
  data: serviceMediaDataSchema,
  updatedAt: z.string().nullable(),
});

export type MediaEntry = z.infer<typeof mediaEntrySchema>;
export type MediaCrewMember = z.infer<typeof mediaCrewMemberSchema>;
export type ServiceMediaData = z.infer<typeof serviceMediaDataSchema>;

export const EMPTY_SERVICE_MEDIA: ServiceMediaData = { entries: {}, crew: [] };
