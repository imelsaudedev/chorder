"use client";

import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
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
  /** Foto e nome atuais de quem tem conta e está na equipe do dia (por id). */
  people: Record<string, { name: string | null; image: string | null }>;
};

async function fetchMedia(url: string): Promise<MediaPayload> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("media");
  const payload = (await res.json()) as MediaPayload;
  // Ações salvas antes de existir o arquivo opcional não têm o campo `file`: valem como "sem arquivo".
  const entries = Object.fromEntries(
    Object.entries(payload.data.entries).map(([key, list]) => [key, list.map((e) => ({ ...e, file: e.file ?? "" }))])
  );
  return { ...payload, data: { ...payload.data, entries, labels: payload.data.labels ?? {}, extras: payload.data.extras ?? { pre: [], pos: [] } } };
}

/** Camada de Mídia da liturgia: lê, e salva a lista inteira com trava otimista (409 = outra pessoa salvou). */
export function useServiceMedia(slug: string | null, enabled = true) {
  const key = enabled && slug ? `/api/services/${slug}/media` : null;
  const { data: payload, mutate, isLoading } = useSWR<MediaPayload>(key, fetchMedia);
  // Atualiza a cada 20s com a aba ativa e pausa após inatividade para não acordar o banco serverless.
  useAutoRevalidate((k) => k === key, { enabled: !!key });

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
      const saved = (await res.json()) as Omit<MediaPayload, "functions" | "people">;
      // Mudou quem está na equipe: busca de novo para trazer a foto de quem entrou.
      const crewChanged = JSON.stringify(payload.data.crew) !== JSON.stringify(next.crew);
      await mutate({ ...payload, ...saved }, { revalidate: crewChanged });
      return true;
    },
    [key, payload, mutate]
  );

  return {
    data: payload?.data ?? null,
    functions: payload?.functions ?? [],
    people: payload?.people ?? {},
    isLoading,
    save,
  };
}
