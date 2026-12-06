import prisma from "@/prisma/client";
import { legacyMirror, mergeByFunction, seedTasks } from "@/lib/media-tasks";
import {
  EMPTY_SERVICE_MEDIA,
  type MediaSeed,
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

/**
 * Tira as chaves vazias; as notas de itens e avisos removidos do Roteiro **ficam** (aparecem em "Removidos do
 * Roteiro"). O pré e o pós-culto criados (`extras`) ficam, mesmo sem ações.
 */
export function dropEmptyKeys(data: ServiceMediaData): ServiceMediaData {
  const entries: ServiceMediaData["entries"] = {};
  const labels: ServiceMediaData["labels"] = {};
  for (const [key, list] of Object.entries(data.entries)) {
    if (list.length === 0) continue;
    entries[key] = list;
    if (data.labels[key]) labels[key] = data.labels[key];
  }
  return { entries, crew: data.crew, labels, extras: data.extras ?? { pre: [], pos: [] } };
}

type SeedPlan = {
  sections?: { units?: { clientId?: string; mediaSeed?: MediaSeed[] }[] }[];
} | null | undefined;

/**
 * Camada da Mídia de um culto novo, montada com as ações pré-salvas do modelo (`mediaSeed` de cada item).
 * Só entram ações de funções que ainda existem; `done` começa em falso e a equipe do dia, vazia. Devolve null se
 * não há nada a semear. A origem (`labels`) fica para a primeira gravação da Mídia, que a preenche.
 */
export function buildSeedMediaData(plan: SeedPlan, validFunctionIds: ReadonlySet<number>): ServiceMediaData | null {
  const entries: ServiceMediaData["entries"] = {};
  for (const section of plan?.sections ?? []) {
    for (const unit of section.units ?? []) {
      if (!unit.clientId) continue;
      const list = (unit.mediaSeed ?? [])
        .filter((a) => validFunctionIds.has(a.functionId))
        .map((a) => {
          const tasks = seedTasks(a).map((t) => ({ id: crypto.randomUUID(), ...t, done: false }));
          return { id: crypto.randomUUID(), functionId: a.functionId, tasks, ...legacyMirror(tasks) };
        });
      // Um cartão por função no item, como na aba Mídia.
      if (list.length > 0) entries[unit.clientId] = mergeByFunction(list);
    }
  }
  return Object.keys(entries).length > 0 ? { entries, crew: [], labels: {}, extras: { pre: [], pos: [] } } : null;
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
