import { z } from "zod";

export const songUnitTypeSchema = z.union([
  z.literal("BLOCK"),
  z.literal("INTRO"),
  z.literal("VERSE"),
  z.literal("PRECHORUS"),
  z.literal("CHORUS"),
  z.literal("BRIDGE"),
  z.literal("INTERLUDE"),
  z.literal("SOLO"),
  z.literal("ENDING"),
  z.literal("TEXT"),
]);

export const songUnitSchema = z.object({
  content: z.string().min(1),
  type: songUnitTypeSchema,
  order: z.number().positive(),
  notes: z.string().nullable(),
  repeatCount: z.number().int().min(1).max(8),
  // Id estável do bloco (lib/song-unit-uid.ts). As rotas preenchem o que faltar antes de validar
  // (normalizeBodyUnitUids), para abas antigas e rascunhos sem uid continuarem salvando.
  uid: z.string().min(1).max(64),
});

export type SongUnitSchema = z.infer<typeof songUnitSchema>;
