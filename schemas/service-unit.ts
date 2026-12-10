import { z } from "zod";
import { arrangementSchema } from "./arrangement";
import { mediaSeedSchema } from "./service-media";
import { songUnitSchema } from "./song-unit";

// O arranjo embutido no item do culto é cópia de leitura de algo que já está salvo
// (o servidor só o usa para copiar blocos ao criar o arranjo do culto). Blocos com
// conteúdo vazio existem em arranjos antigos/importados; a regra de "conteúdo
// obrigatório" vale ao editar uma música, não deve impedir de salvar o culto.
// O uid do bloco é opcional aqui (só validação do servidor, não formulário): rascunhos de liturgia guardados no
// aparelho antes do uid existir não o têm; `syncPlanArrangements` preenche ao copiar (lib/song-unit-uid.ts).
const embeddedArrangementSchema = arrangementSchema
  .innerType()
  .extend({
    units: z.array(songUnitSchema.extend({ content: z.string(), uid: z.string().max(64).optional() })).optional(),
  });

export const serviceUnitTypeSchema = z.enum([
  "SONG",
  "FALA",
  "LEITURA",
  "ORACAO",
  "AVISOS",
  "SERMAO",
  "VIDEO",
  "ENCENACAO",
  "OUTRO",
]);

export const serviceUnitSchema = z.object({
  id: z.number().optional(),
  clientId: z.string(),
  type: serviceUnitTypeSchema,
  semitoneTranspose: z.number().nullable(),
  arrangementId: z.number().nullable(),
  arrangement: embeddedArrangementSchema.optional().nullable(),
  order: z.number().positive(),
  durationMin: z.number().nullable().optional(),
  label: z.string().nullable().optional(),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata: z.any().nullable().optional(),
  // Só ao criar o culto a partir de um modelo: ações da Mídia pré-salvas (não entram no plano; viram a camada da Mídia).
  mediaSeed: z.array(mediaSeedSchema).max(50).optional(),
});

export type ServiceUnitSchema = z.infer<typeof serviceUnitSchema>;
