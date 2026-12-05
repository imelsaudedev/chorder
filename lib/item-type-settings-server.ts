import prisma from "@/prisma/client";
import { unstable_cache } from "next/cache";
import { DEFAULT_ITEM_TYPE_SETTINGS, resolveItemTypeSettings, type ItemTypeSettings } from "./item-type-settings";

export const ITEM_TYPE_SETTINGS_TAG = "item-type-settings";

// Com cache: o layout lê em toda página e não deve acordar o Neon à toa. Salvar no
// Admin invalida a tag. Um erro aqui não é guardado no cache (sai pelo throw).
const readCached = unstable_cache(
  async (): Promise<ItemTypeSettings> => {
    const rows = await prisma.serviceItemTypeSetting.findMany({
      select: { type: true, label: true, hue: true, order: true },
    });
    return resolveItemTypeSettings(rows);
  },
  ["item-type-settings"],
  { tags: [ITEM_TYPE_SETTINGS_TAG] }
);

/**
 * Ajustes do Admin nos tipos de item. Se a tabela ainda não existir (deploy sem a
 * migration, rollback) ou o banco falhar, valem os padrões do código, sem quebrar a página.
 */
export async function getItemTypeSettings(): Promise<ItemTypeSettings> {
  try {
    return await readCached();
  } catch (err) {
    console.error("Tipos de item: usando os padrões (falha ao ler os ajustes)", err);
    return DEFAULT_ITEM_TYPE_SETTINGS;
  }
}
