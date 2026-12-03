import { readTemplateMedia } from "@/lib/template-utils";
import prisma from "@/prisma/client";
import { serviceMediaDataSchema } from "@/schemas/service-media";

import { MEDIA_FUNCTION_PALETTE } from "@/lib/media-palette";

export type PreferredPerson = { userId: string | null; name: string; image?: string | null };
export type MediaFunctionFields = { name: string; color: string; usesColors: boolean; preferred: PreferredPerson[] };

/** Lê `preferred` do banco (JSON) de forma segura. */
export function readPreferred(value: unknown): PreferredPerson[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const o = v as { userId?: unknown; name?: unknown };
    return typeof o?.name === "string" && o.name.trim()
      ? [{ userId: typeof o.userId === "string" ? o.userId : null, name: o.name }]
      : [];
  });
}

/** Funções com `preferred` já lido e a foto atual de cada conta (a foto não é guardada: vem da conta). */
export async function withPreferredPeople<T extends { preferred: unknown }>(
  functions: T[]
): Promise<(Omit<T, "preferred"> & { preferred: PreferredPerson[] })[]> {
  const parsed = functions.map((f) => ({ ...f, preferred: readPreferred(f.preferred) }));
  const ids = [...new Set(parsed.flatMap((f) => f.preferred.flatMap((p) => (p.userId ? [p.userId] : []))))];
  const users = ids.length
    ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, image: true } })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  return parsed.map((f) => ({
    ...f,
    preferred: f.preferred.map((p) => {
      const u = p.userId ? byId.get(p.userId) : undefined;
      return { userId: p.userId, name: u?.name ?? p.name, image: u?.image ?? null };
    }),
  }));
}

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
  if (b.preferred !== undefined) {
    if (!Array.isArray(b.preferred) || b.preferred.length > 20) return { error: "Pessoas preferenciais inválidas (até 20)" };
    const list: PreferredPerson[] = [];
    for (const item of b.preferred) {
      const o = item as { userId?: unknown; name?: unknown };
      const name = typeof o?.name === "string" ? o.name.trim() : "";
      if (!name || name.length > 120 || (o.userId != null && typeof o.userId !== "string")) {
        return { error: "Pessoa preferencial inválida" };
      }
      list.push({ userId: (o.userId as string | null | undefined) ?? null, name });
    }
    data.preferred = list;
  } else if (!partial) {
    data.preferred = [];
  }
  return { data };
}

/** Uma função está em uso se alguma entrada ou membro da equipe de qualquer liturgia a referencia. */
export async function isMediaFunctionInUse(functionId: number): Promise<boolean> {
  // Ações pré-salvas nos modelos de liturgia também contam.
  const templates = await prisma.serviceTemplate.findMany({ select: { items: true } });
  const inTemplate = templates.some((t) =>
    (((t.items as { sections?: { units?: { media?: unknown }[] }[] } | null)?.sections ?? [])
      .flatMap((s) => s.units ?? [])
      .some((u) => readTemplateMedia(u.media).some((a) => a.functionId === functionId)))
  );
  if (inTemplate) return true;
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
