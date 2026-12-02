import prisma from "@/prisma/client";
import { serviceMediaDataSchema } from "@/schemas/service-media";

import { MEDIA_FUNCTION_PALETTE } from "@/lib/media-palette";

export type MediaFunctionFields = { name: string; color: string; usesColors: boolean };

/** Valida o corpo do POST (completo) ou do PATCH (parcial) das funções. */
export function parseMediaFunctionFields(
  body: unknown,
  { partial }: { partial: boolean }
): { data: Partial<MediaFunctionFields> } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: Partial<MediaFunctionFields> = {};

  if (b.name !== undefined || !partial) {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 40) return { error: "Nome obrigatório (até 40 caracteres)" };
    data.name = name;
  }
  if (b.color !== undefined || !partial) {
    const color = b.color ?? MEDIA_FUNCTION_PALETTE[5];
    if (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color)) {
      return { error: "Cor inválida (use #rrggbb)" };
    }
    data.color = color.toLowerCase();
  }
  if (b.usesColors !== undefined || !partial) {
    if (b.usesColors !== undefined && typeof b.usesColors !== "boolean") {
      return { error: "usesColors deve ser booleano" };
    }
    data.usesColors = (b.usesColors as boolean | undefined) ?? false;
  }
  return { data };
}

/** Uma função está em uso se alguma entrada ou membro da equipe de qualquer liturgia a referencia. */
export async function isMediaFunctionInUse(functionId: number): Promise<boolean> {
  const rows = await prisma.serviceMedia.findMany({ select: { data: true } });
  return rows.some((row) => {
    const parsed = serviceMediaDataSchema.safeParse(row.data);
    if (!parsed.success) return false;
    const { entries, crew } = parsed.data;
    return (
      crew.some((c) => c.functionId === functionId) ||
      Object.values(entries).some((list) => list.some((e) => e.functionId === functionId))
    );
  });
}
