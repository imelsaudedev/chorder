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

/** Tira as chaves vazias; as notas de itens e avisos removidos do Roteiro **ficam** (aparecem em "Removidos do Roteiro"). */
export function dropEmptyKeys(data: ServiceMediaData): ServiceMediaData {
  const entries: ServiceMediaData["entries"] = {};
  const labels: ServiceMediaData["labels"] = {};
  for (const [key, list] of Object.entries(data.entries)) {
    if (list.length === 0) continue;
    entries[key] = list;
    if (data.labels[key]) labels[key] = data.labels[key];
  }
  return { entries, crew: data.crew, labels };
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
  input: { data: ServiceMediaData; updatedAt: string | null }
): Promise<ServiceMediaRecord> {
  const data = dropEmptyKeys(input.data);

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
