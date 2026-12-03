"use client";

import type { MediaFunctionItem } from "@/components/service/ServiceMediaView/useServiceMedia";
import useSWR from "swr";

/** As funções da Mídia (Áudio, Projeção...), para quem as escolhe fora da aba Mídia (ex.: o editor de modelos). */
export function useMediaFunctionList(enabled = true) {
  const { data, isLoading } = useSWR<MediaFunctionItem[]>(
    enabled ? "/api/media-functions" : null,
    (url: string) => fetch(url).then((r) => (r.ok ? r.json() : []))
  );
  return { functions: Array.isArray(data) ? data : [], isLoading };
}
