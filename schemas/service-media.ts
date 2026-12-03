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

/**
 * Uma ação da Mídia: o que fazer (texto) e, se for o caso, o arquivo a usar (só o nome: o arquivo em si não é
 * guardado). Precisa de pelo menos um dos dois.
 */
export const mediaEntrySchema = z
  .object({
    id: z.string().min(1).max(64),
    functionId: z.number().int(),
    text: z.string().max(500),
    // Registros antigos não têm o campo: valem como "sem arquivo".
    file: z.string().max(200).default(""),
    colors: z.array(z.enum(MEDIA_COLORS)).max(MEDIA_COLORS.length),
    done: z.boolean(),
  })
  .refine((e) => e.text.trim() !== "" || e.file.trim() !== "", { message: "Informe o que fazer ou o arquivo" });

/**
 * Ação da Mídia pré-salva num item de um modelo de liturgia: o que será criado, já na aba Mídia, quando um culto
 * nasce desse modelo (sem `id` nem `done`, que só existem no culto).
 */
export const mediaSeedSchema = z
  .object({
    functionId: z.number().int(),
    text: z.string().max(500),
    file: z.string().max(200).default(""),
    colors: z.array(z.enum(MEDIA_COLORS)).max(MEDIA_COLORS.length).default([]),
  })
  .refine((a) => a.text.trim() !== "" || a.file.trim() !== "", { message: "Informe o que fazer ou o arquivo" });

export type MediaSeed = z.infer<typeof mediaSeedSchema>;

export const mediaCrewMemberSchema = z.object({
  functionId: z.number().int(),
  userId: z.string().nullable(),
  name: z.string().min(1).max(120),
});

/**
 * De onde a ação veio, guardado quando ela é salva: o título do item do Roteiro e, nos avisos, o texto do aviso.
 * Serve para a seção "Removidos do Roteiro" dizer a que a ação pertencia depois que o item ou aviso sai do Roteiro.
 */
export const mediaLabelSchema = z.object({
  title: z.string().max(200),
  aviso: z.string().max(300).default(""),
});

export const serviceMediaDataSchema = z.object({
  // chave = clientId do item do roteiro
  entries: z.record(z.string(), z.array(mediaEntrySchema).max(50)),
  crew: z.array(mediaCrewMemberSchema).max(60),
  // chave (item ou item#aviso) -> de onde veio; registros antigos não têm
  labels: z.record(z.string(), mediaLabelSchema).default({}),
});

/** Corpo do PUT: os dados e o `updatedAt` lido (trava otimista; null = ainda não existia). */
export const serviceMediaPutSchema = z.object({
  data: serviceMediaDataSchema,
  updatedAt: z.string().nullable(),
});

export type MediaEntry = z.infer<typeof mediaEntrySchema>;
export type MediaCrewMember = z.infer<typeof mediaCrewMemberSchema>;
export type ServiceMediaData = z.infer<typeof serviceMediaDataSchema>;

export type MediaLabel = z.infer<typeof mediaLabelSchema>;

export const EMPTY_SERVICE_MEDIA: ServiceMediaData = { entries: {}, crew: [], labels: {} };
