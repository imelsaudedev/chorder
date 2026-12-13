"use client";

import { readStorage, writeStorage } from "@/hooks/useLocalStorageState";
import { useEffect, useState } from "react";

/**
 * Layout da aba Mídia (botão "Layout"): o que aparece em volta dos cartões e nas tarefas. Só no aparelho e só
 * nesta aba (o Roteiro e as Cifras têm o seu).
 */
export type MediaLayout = {
  /** Nome do tipo ao lado do ícone ("Música", "Fala"…), que só aparece a partir de `lg`. */
  typeLabels: boolean;
  /** Horário e duração de cada item. */
  times: boolean;
  /** Quem faz (o subtítulo do item). */
  people: boolean;
  /** Caixa de ✓ das tarefas. Sem ela a tela só lê: o texto não marca e a tarefa feita não fica riscada. */
  checkboxes: boolean;
  /** Cartões em colunas conforme o espaço (até 4) ou numa coluna só. */
  columns: "auto" | "one";
};

export const DEFAULT_MEDIA_LAYOUT: MediaLayout = { typeLabels: true, times: true, people: true, checkboxes: true, columns: "auto" };

const KEY = "midia-layout:v1";

/** Junta o guardado com o padrão: campo ausente ou de tipo errado vale o padrão. */
export function parseMediaLayout(raw: unknown): MediaLayout {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bool = (k: "typeLabels" | "times" | "people" | "checkboxes") => (typeof v[k] === "boolean" ? (v[k] as boolean) : DEFAULT_MEDIA_LAYOUT[k]);
  return {
    typeLabels: bool("typeLabels"),
    times: bool("times"),
    people: bool("people"),
    checkboxes: bool("checkboxes"),
    columns: v.columns === "one" ? "one" : "auto",
  };
}

export const isDefaultMediaLayout = (l: MediaLayout) =>
  (Object.keys(DEFAULT_MEDIA_LAYOUT) as (keyof MediaLayout)[]).every((k) => l[k] === DEFAULT_MEDIA_LAYOUT[k]);

/**
 * Layout guardado no aparelho. Começa no padrão e lê o guardado depois de montar, para o HTML do servidor e o da
 * primeira renderização baterem.
 */
export function useMediaLayout(): [MediaLayout, (patch: Partial<MediaLayout> | null) => void] {
  const [layout, setLayout] = useState<MediaLayout>(DEFAULT_MEDIA_LAYOUT);
  useEffect(() => setLayout(parseMediaLayout(readStorage<unknown>(KEY, null))), []);
  function update(patch: Partial<MediaLayout> | null) {
    setLayout((prev) => {
      const next = patch ? { ...prev, ...patch } : DEFAULT_MEDIA_LAYOUT;
      writeStorage(KEY, next);
      return next;
    });
  }
  return [layout, update];
}
