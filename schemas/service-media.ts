import { z } from "zod";

/**
 * As 7 cores originais das bolinhas (funções que usam cores, ex.: Luzes). Ficam como estão no campo `colors` da
 * ação, que o código anterior às tarefas lê e valida só com elas: cor nova ali faria o código antigo descartar a
 * camada inteira num rollback. As cores novas e as meia/meia vivem só nas tarefas.
 */
export const MEDIA_COLORS = [
  "roxo",
  "vermelho",
  "azul",
  "verde",
  "ambar",
  "rosa",
  "branco",
] as const;

/** Todas as cores com nome (as 7 originais + as novas); a cor de cada uma está em `lib/media-palette.ts`. */
export const MEDIA_COLOR_IDS = [
  "vermelho",
  "laranja",
  "ambar",
  "amarelo",
  "lima",
  "verde",
  "ciano",
  "ceu",
  "azul",
  "anil",
  "roxo",
  "lavanda",
  "magenta",
  "rosa",
  "branco-quente",
  "branco",
  "preto",
] as const;
export type MediaColorId = (typeof MEDIA_COLOR_IDS)[number];

const COLOR_ID_SET: ReadonlySet<string> = new Set(MEDIA_COLOR_IDS);

/** Cor escolhida livremente no seletor (`#rrggbb`, minúsculas). */
export const CUSTOM_COLOR = /^#[0-9a-f]{6}$/;

/**
 * Uma bolinha: uma cor com nome (`azul`), uma cor livre (`#3366ff`) ou meia/meia de duas diferentes
 * (`azul/ambar`, `azul/#3366ff`).
 */
export const mediaColorSchema = z.string().refine(
  (v) => {
    const parts = v.split("/");
    return (
      parts.length <= 2 &&
      parts.every((p) => COLOR_ID_SET.has(p) || CUSTOM_COLOR.test(p)) &&
      (parts.length === 1 || parts[0] !== parts[1])
    );
  },
  { message: "Cor inválida" }
);

/**
 * Uma tarefa dentro de uma ação: o que fazer, cores (se a função usa cores), o arquivo a usar (só o nome) e o ✓
 * dela. Precisa do texto ou do arquivo.
 */
export const mediaTaskSchema = z
  .object({
    id: z.string().min(1).max(64),
    text: z.string().trim().max(300),
    colors: z.array(mediaColorSchema).max(8).default([]),
    file: z.string().trim().max(200).default(""),
    done: z.boolean(),
  })
  .refine((t) => t.text !== "" || t.file !== "", { message: "Informe o que fazer ou o arquivo" });
export type MediaTask = z.infer<typeof mediaTaskSchema>;

/** Tarefa pré-salva num modelo (sem id nem ✓, que só existem no culto). */
export const mediaSeedTaskSchema = z
  .object({
    text: z.string().trim().max(300),
    colors: z.array(mediaColorSchema).max(8).default([]),
    file: z.string().trim().max(200).default(""),
  })
  .refine((t) => t.text !== "" || t.file !== "", { message: "Informe o que fazer ou o arquivo" });

/**
 * Uma ação da Mídia: o cartão de **uma função** num item (há um só por função em cada item), com as tarefas dela
 * (o que fazer, cores, arquivo e ✓ de cada uma).
 *
 * `tasks` é o formato atual. `text`, `file`, `colors` e `done` são o formato anterior às tarefas, que continua
 * gravado como espelho (texto das tarefas, o primeiro arquivo, só as cores originais, ✓ quando todas estão feitas;
 * `lib/media-tasks.ts`) para o código antigo seguir lendo a camada se o deploy voltar atrás. Ação antiga sem
 * `tasks` vale como uma tarefa, e várias da mesma função no mesmo item aparecem (e são gravadas) como um cartão.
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
    tasks: z.array(mediaTaskSchema).max(20).optional(),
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
    // Formato atual; `text` e `colors` ficam como espelho, como na ação do culto.
    tasks: z.array(mediaSeedTaskSchema).max(20).optional(),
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

/**
 * Um item só da Mídia (pré ou pós-culto): título (vazio = "Pré-culto"/"Pós-culto") e duração em minutos. As ações
 * dele ficam em `entries`, na chave `@<id>` (`lib/media-keys.ts#mediaOnlyKey`).
 */
export const mediaOnlyItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().max(120),
  durationMin: z.number().min(0).max(600).nullable(),
});
export type MediaOnlyItem = z.infer<typeof mediaOnlyItemSchema>;

const EMPTY_EXTRAS = { pre: [] as MediaOnlyItem[], pos: [] as MediaOnlyItem[] };

/** Itens só da Mídia, antes e depois do culto, em ordem. Formato inesperado vale como vazio (não derruba a camada). */
export const mediaExtrasSchema = z
  .object({
    pre: z.array(mediaOnlyItemSchema).max(20).default([]),
    pos: z.array(mediaOnlyItemSchema).max(20).default([]),
  })
  .catch(EMPTY_EXTRAS);
export type MediaExtras = z.infer<typeof mediaExtrasSchema>;

export const serviceMediaDataSchema = z.object({
  // chave = clientId do item do roteiro
  entries: z.record(z.string(), z.array(mediaEntrySchema).max(50)),
  crew: z.array(mediaCrewMemberSchema).max(60),
  // chave (item ou item#aviso) -> de onde veio; registros antigos não têm
  labels: z.record(z.string(), mediaLabelSchema).default({}),
  // Pré e pós-culto: itens só da Mídia (sem item no Roteiro), em ordem; existem mesmo sem ações.
  extras: mediaExtrasSchema.default(EMPTY_EXTRAS),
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

export const EMPTY_SERVICE_MEDIA: ServiceMediaData = { entries: {}, crew: [], labels: {}, extras: { pre: [], pos: [] } };
