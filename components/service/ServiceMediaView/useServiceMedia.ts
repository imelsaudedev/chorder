"use client";

import type { ServiceMediaData } from "@/schemas/service-media";
import { useCallback } from "react";
import { toast } from "sonner";
import useSWR from "swr";

export type MediaFunctionItem = {
  id: number;
  name: string;
  color: string;
  usesColors: boolean;
  order: number;
  preferred: { userId: string | null; name: string; image?: string | null }[];
};

type MediaPayload = {
  data: ServiceMediaData;
  /** null enquanto nada foi salvo. */
  updatedAt: string | null;
  functions: MediaFunctionItem[];
};

async function fetchMedia(url: string): Promise<MediaPayload> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("media");
  return res.json();
}

/** Camada de Mídia da liturgia: lê, e salva a lista inteira com trava otimista (409 = outra pessoa salvou). */
export function useServiceMedia(slug: string | null, enabled = true) {
  const key = enabled && slug ? `/api/services/${slug}/media` : null;
  const { data: payload, mutate, isLoading } = useSWR<MediaPayload>(key, fetchMedia, {
    refreshInterval: 20_000,
  });

  const save = useCallback(
    async (next: ServiceMediaData): Promise<boolean> => {
      if (!key || !payload) return false;
      // Mostra na hora; se o servidor recusar, volta ao que ele tem.
      await mutate({ ...payload, data: next }, { revalidate: false });
      const res = await fetch(key, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: next, updatedAt: payload.updatedAt }),
      });
      if (!res.ok) {
        toast.error(
          res.status === 409
            ? "Outra pessoa alterou a mídia ao mesmo tempo. Recarreguei; tente de novo."
            : "Não foi possível salvar."
        );
        await mutate();
        return false;
      }
      const saved = (await res.json()) as Omit<MediaPayload, "functions">;
      await mutate({ ...payload, ...saved }, { revalidate: false });
      return true;
    },
    [key, payload, mutate]
  );

  return {
    data: payload?.data ?? null,
    functions: payload?.functions ?? [],
    isLoading,
    save,
  };
}
