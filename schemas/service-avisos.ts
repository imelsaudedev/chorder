import { z } from "zod";

const avisoSchema = z.object({ id: z.string().min(1).max(64), text: z.string().max(300) });
const stateSchema = z.object({
  items: z.array(avisoSchema).max(80),
  durationMin: z.number().int().min(0).max(600).nullable(),
});

/** Edição dos avisos de um item pela aba Mídia: o que a pessoa viu (`base`) e o que ficou (`next`). */
export const avisosPatchSchema = z.object({
  unitClientId: z.string().min(1).max(64),
  base: stateSchema,
  next: stateSchema,
});
