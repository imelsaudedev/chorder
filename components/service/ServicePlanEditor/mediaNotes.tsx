"use client";

import { avisoKey } from "@/lib/media-keys";
import { ClientServiceUnit } from "@/prisma/models";
import { createContext, useContext } from "react";
import type { AvisosMeta } from "./unitSummary";

/**
 * Quantas notas da Mídia há em cada item ou aviso do roteiro, para o Roteiro avisar antes de remover algo que a
 * Mídia já preencheu. As notas não são apagadas (ficam em "Removidos do Roteiro" na aba Mídia): é só para
 * a pessoa remover sabendo.
 */
const MediaNotesContext = createContext<{ count: (key: string) => number }>({ count: () => 0 });

export const MediaNotesProvider = MediaNotesContext.Provider;

export function useMediaNoteCount() {
  return useContext(MediaNotesContext).count;
}

/** Notas da Mídia no item inteiro: as dele e as de cada aviso dele. */
export function notesInUnit(unit: ClientServiceUnit, count: (key: string) => number): number {
  let total = count(unit.clientId);
  if (unit.type === "AVISOS") {
    for (const item of (unit.metadata as AvisosMeta | null)?.items ?? []) total += count(avisoKey(unit.clientId, item.id));
  }
  return total;
}

export const notesLabel = (n: number) => `${n} ${n === 1 ? "nota" : "notas"} da Mídia`;
