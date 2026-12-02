import prisma from "@/prisma/client";
import { serviceMediaDataSchema } from "@/schemas/service-media";

/** Paleta fixa de função (hex): o `Tag` calcula o tom claro/escuro a partir daqui. */
export const MEDIA_FUNCTION_PALETTE = [
  "#3b82f6", // azul
  "#10b981", // verde
  "#f59e0b", // âmbar
  "#ec4899", // rosa
  "#8b5cf6", // violeta
  "#6b7280", // cinza
] as const;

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
    if (!(MEDIA_FUNCTION_PALETTE as readonly unknown[]).includes(color)) {
      return { error: "Cor fora da paleta" };
    }
    data.color = color as string;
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
