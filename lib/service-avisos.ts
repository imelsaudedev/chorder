import { mergeAvisos, type AvisosState } from "@/lib/avisos-merge";
import prisma from "@/prisma/client";
import type { Prisma } from "@prisma/client";

type PlanUnit = { clientId?: string; type?: string; durationMin?: number | null; metadata?: { items?: { id: string; text: string }[] } | null };
type Plan = { sections?: { units?: PlanUnit[] }[] };

export type SaveAvisosResult =
  | { ok: true; state: AvisosState; conflicts: string[] }
  | { ok: false; reason: "not_found" | "conflict" };

const ATTEMPTS = 3;

/**
 * Grava os avisos de um item do plano a partir da aba Mídia, mesclando por id sobre a versão que está no servidor
 * (ver `mergeAvisos`). Troca só os avisos e a duração desse item: o resto do plano segue como estiver. Se o plano
 * mudou entre a leitura e a escrita (`updatedAt`), lê de novo e refaz a mescla.
 */
export async function saveAvisosFromMedia(
  slug: string,
  unitClientId: string,
  base: AvisosState,
  next: AvisosState
): Promise<SaveAvisosResult> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const service = await prisma.service.findFirst({
      where: { slug, isDeleted: false },
      select: { id: true, plan: true, updatedAt: true },
    });
    if (!service) return { ok: false, reason: "not_found" };

    const plan = structuredClone((service.plan ?? {}) as Plan);
    const unit = plan.sections?.flatMap((s) => s.units ?? []).find((u) => u.clientId === unitClientId);
    if (!unit || unit.type !== "AVISOS") return { ok: false, reason: "not_found" };

    const current: AvisosState = { items: unit.metadata?.items ?? [], durationMin: unit.durationMin ?? null };
    const { merged, conflicts } = mergeAvisos(base, next, current);

    unit.metadata = { ...(unit.metadata ?? {}), items: merged.items.filter((i) => i.text.trim()) };
    unit.durationMin = merged.durationMin;

    const { count } = await prisma.service.updateMany({
      where: { id: service.id, updatedAt: service.updatedAt },
      data: { plan: plan as unknown as Prisma.InputJsonValue },
    });
    if (count === 1) return { ok: true, state: { items: unit.metadata.items ?? [], durationMin: merged.durationMin }, conflicts };
  }
  return { ok: false, reason: "conflict" };
}
