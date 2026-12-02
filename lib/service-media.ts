import prisma from "@/prisma/client";
import {
  EMPTY_SERVICE_MEDIA,
  serviceMediaDataSchema,
  type ServiceMediaData,
} from "@/schemas/service-media";

export class ServiceMediaConflictError extends Error {
  constructor() {
    super("media_conflict");
  }
}

export type ServiceMediaRecord = {
  data: ServiceMediaData;
  /** null enquanto nada foi salvo. */
  updatedAt: string | null;
};

/** Tira as entradas de itens que não existem mais no roteiro (clientIds do plano). */
export function pruneOrphanEntries(
  data: ServiceMediaData,
  validClientIds: ReadonlySet<string>
): ServiceMediaData {
  const entries: ServiceMediaData["entries"] = {};
  for (const [clientId, list] of Object.entries(data.entries)) {
    if (validClientIds.has(clientId) && list.length > 0) entries[clientId] = list;
  }
  return { entries, crew: data.crew };
}

/** clientIds dos itens do plano (JSON de `Service.plan`). */
export function planClientIds(plan: unknown): Set<string> {
  const ids = new Set<string>();
  const sections = (plan as { sections?: { units?: { clientId?: unknown }[] }[] } | null)
    ?.sections;
  for (const section of sections ?? []) {
    for (const unit of section.units ?? []) {
      if (typeof unit.clientId === "string") ids.add(unit.clientId);
    }
  }
  return ids;
}

export async function getServiceMedia(serviceId: number): Promise<ServiceMediaRecord> {
  const row = await prisma.serviceMedia.findUnique({ where: { serviceId } });
  if (!row) return { data: EMPTY_SERVICE_MEDIA, updatedAt: null };
  const parsed = serviceMediaDataSchema.safeParse(row.data);
  return {
    data: parsed.success ? parsed.data : EMPTY_SERVICE_MEDIA,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Grava a camada de Mídia com trava otimista pelo `updatedAt` lido.
 * Nunca toca em `Service` (nem em `Service.updatedAt`).
 */
export async function saveServiceMedia(
  serviceId: number,
  plan: unknown,
  input: { data: ServiceMediaData; updatedAt: string | null }
): Promise<ServiceMediaRecord> {
  const data = pruneOrphanEntries(input.data, planClientIds(plan));

  if (input.updatedAt === null) {
    try {
      const row = await prisma.serviceMedia.create({ data: { serviceId, data } });
      return { data, updatedAt: row.updatedAt.toISOString() };
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") throw new ServiceMediaConflictError();
      throw error;
    }
  }

  const now = new Date();
  const { count } = await prisma.serviceMedia.updateMany({
    where: { serviceId, updatedAt: new Date(input.updatedAt) },
    data: { data, updatedAt: now },
  });
  if (count === 0) throw new ServiceMediaConflictError();
  return { data, updatedAt: now.toISOString() };
}
