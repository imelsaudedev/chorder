"use client";

import { ClientArrangement, ClientService, ClientServiceTemplate, ClientSong, ClientTagGroup, RecentServiceEntry, ServiceListItem } from "@/prisma/models";
import useSWR from "swr";
import useSWRMutation from "swr/mutation";

type FetchSongsArgs = {
  query?: string;
  limitLines?: number;
  forceIncludeFirstLine?: boolean;
  excludedSongSlugs?: string[];
  tagIds?: number[];
  withUsageStats?: boolean;
};
export function useFetchSongs({
  query,
  limitLines,
  forceIncludeFirstLine,
  excludedSongSlugs,
  tagIds,
  withUsageStats,
}: FetchSongsArgs) {
  const params = new URLSearchParams();
  if (query) {
    params.set("query", query);
  }
  if (limitLines) {
    params.set("limitLines", limitLines.toString());
  }
  if (forceIncludeFirstLine) {
    params.set("forceIncludeFirstLine", forceIncludeFirstLine.toString());
  }
  if (excludedSongSlugs && excludedSongSlugs.length > 0) {
    params.set("excludedSongSlugs", excludedSongSlugs.join(","));
  }
  if (tagIds && tagIds.length > 0) {
    params.set("tagIds", tagIds.join(","));
  }
  if (withUsageStats) {
    params.set("withUsageStats", "true");
  }
  const queryString = params.toString();
  const { data, error, isLoading } = useSWR(
    ["/api/songs", queryString],
    ([url, queryString]: [string, string]) =>
      fetch(`${url}?${queryString}`).then((res) => res.json())
  );
  return {
    songs: data as ClientSong[],
    isLoading,
    isError: error,
  };
}

export function useFetchSong(slug: string) {
  const { data, error, isLoading } = useSWR(`/api/songs/${slug}`, (...args) =>
    fetch(...args).then((res) => res.json())
  );
  return {
    song: data as ClientSong,
    isLoading,
    isError: error,
  };
}

type FetchSongArrangementsArgs = {
  includeUnits?: boolean;
  includeSong?: boolean;
};
export function useFetchSongArrangements(
  slug: string,
  { includeSong = false, includeUnits = false }: FetchSongArrangementsArgs = {}
) {
  const { data, error, isLoading } = useSWR(
    [
      `/api/songs/${slug}/arrangements`,
      `includeUnits=${(!!includeUnits).toString()}&includeSong=${(!!includeSong).toString()}`,
    ],
    ([url, queryString]: [string, string]) =>
      fetch(`${url}?${queryString}`).then((res) => res.json())
  );
  return {
    arrangements: data as ClientArrangement[],
    isLoading,
    isError: error,
  };
}

export function useFetchArrangement(
  songSlug?: string,
  arrangementId?: number,
  initialArrangement?: ClientArrangement | null
) {
  if (!songSlug && !arrangementId && !initialArrangement) {
    throw new Error(
      "Either songSlug, arrangementId or initialArrangement must be provided"
    );
  }

  const arrangementIdStr = arrangementId?.toString() ?? "default";
  const url = songSlug
    ? `/api/songs/${songSlug}/arrangements/${arrangementIdStr}`
    : `/api/arrangements/${arrangementIdStr}`;
  const queryString = "includeSong=true&includeUnits=true";

  const { data, error, isLoading } = useSWR(
    [url, queryString],
    ([url, queryString]: [string, string]) => {
      if (initialArrangement) {
        return Promise.resolve(initialArrangement);
      }
      return fetch(`${url}?${queryString}`).then((res) => res.json());
    }
  );
  return {
    arrangement: initialArrangement
      ? initialArrangement
      : (data as (ClientArrangement & { song: ClientSong }) | null),
    isLoading,
    isError: error,
  };
}

export function useCreateOrUpdateArrangement(
  arrangementId?: number | null,
  // Quem salva aqui nunca edita youtubeUrl/audios diretamente (isso é do
  // ServiceMediaReferences, que salva na hora) — sem isso, um save "cheio"
  // feito logo após inserir um vídeo sobrescreve o vídeo de volta pra
  // vazio, com o valor desatualizado que este formulário carregava.
  options: { preserveMedia?: boolean } = {}
) {
  async function createOrUpdateArrangement(
    url: string,
    { arg }: { arg: ClientArrangement }
  ) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(arg),
    });
    if (!response.ok) {
      throw new Error("Failed to create arrangement");
    }
    return response.json();
  }

  const baseUrl = arrangementId
    ? `/api/arrangements/${arrangementId}`
    : "/api/arrangements";
  const url = options.preserveMedia ? `${baseUrl}?preserveMedia=true` : baseUrl;

  const { data, trigger, isMutating, error } = useSWRMutation(
    url,
    createOrUpdateArrangement
  );
  return {
    arrangement: data as ClientArrangement | undefined,
    createOrUpdateArrangement: trigger,
    isMutating,
    isError: error,
  };
}

export function useDeleteArrangement(arrangementId: number) {
  const deleteArrangement = async () => {
    const response = await fetch(`/api/arrangements/${arrangementId}`, {
      method: "DELETE",
    });
    return response.ok;
  };

  const { data, trigger, isMutating, error } = useSWRMutation(
    `/api/arrangements/${arrangementId}`,
    deleteArrangement
  );

  return {
    success: data as boolean | undefined,
    deleteArrangement: trigger,
    isMutating,
    isError: error,
  };
}

export function useMoveArrangement(arrangementId: number) {
  async function moveArrangement(url: string, { arg }: { arg: string }) {
    const response = await fetch(`${url}/move`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ targetSong: arg }),
    });
    if (!response.ok) {
      throw new Error("Failed to move arrangement");
    }
    return response.json();
  }

  const { trigger, isMutating, error } = useSWRMutation(
    `/api/arrangements/${arrangementId}`,
    moveArrangement
  );

  return {
    moveArrangement: trigger,
    isMutating,
    isError: error,
  };
}

export function useMakeArrangementDefault(arrangementId: number) {
  async function makeDefault(url: string) {
    const response = await fetch(`${url}/default`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error("Failed to make arrangement default");
    }
    return response.json();
  }

  const { trigger, isMutating, error } = useSWRMutation(
    `/api/arrangements/${arrangementId}`,
    makeDefault
  );

  return {
    makeArrangementDefault: trigger,
    isMutating,
    isError: error,
  };
}

export function useDuplicateArrangement(arrangementId: number) {
  async function duplicateArrangement(url: string) {
    const response = await fetch(`${url}/duplicate`, {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error("Failed to duplicate arrangement");
    }
    return response.json();
  }

  const { trigger, isMutating, error, data } = useSWRMutation(
    `/api/arrangements/${arrangementId}`,
    duplicateArrangement
  );

  return {
    duplicateArrangement: trigger,
    isMutating,
    isError: error,
    duplicatedArrangement: data,
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function useFetchServices(enabled = true) {
  const { data, error, isLoading } = useSWR<ClientService[]>(
    enabled ? "/api/services" : null,
    (u: string) => fetchJson<ClientService[]>(u)
  );
  return {
    services: Array.isArray(data) ? data : undefined,
    isLoading,
    isError: error,
  };
}

export function useFetchServicesList(scope: "church" | "personal" = "church") {
  const url =
    scope === "personal"
      ? "/api/services?view=list&scope=personal"
      : "/api/services?view=list";
  const { data, error, isLoading } = useSWR<ServiceListItem[]>(url, (u: string) =>
    fetchJson<ServiceListItem[]>(u)
  );
  return {
    services: Array.isArray(data) ? data : undefined,
    isLoading,
    isError: error,
  };
}

export function useFetchService(
  slugOrId: string | number | null,
  shareToken?: string | null
) {
  const query = shareToken ? `?share=${encodeURIComponent(shareToken)}` : "";
  const url = slugOrId === null ? null : `/api/services/${slugOrId}${query}`;
  const { data, error, isLoading } = useSWR<ClientService>(url, (u: string) =>
    fetchJson<ClientService>(u)
  );
  return {
    service: data,
    isLoading,
    isError: error,
  };
}

export function useDeleteService(slugOrId: string | number) {
  async function deleteService(url: string) {
    const response = await fetch(url, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error("Failed to delete service");
    }
    return response.status === 204;
  }

  const { trigger, isMutating, error } = useSWRMutation(
    `/api/services/${slugOrId}`,
    deleteService
  );

  return {
    deleteService: trigger,
    isMutating,
    isError: error,
  };
}

export class ServiceSaveError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ServiceSaveError";
    this.status = status;
  }
}

export function useCreateOrUpdateService(
  serviceIdOrSlug: string | number | null
) {
  async function createOrUpdateService(url: string, { arg }: { arg: any }) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(arg),
    });
    if (!response.ok) {
      const message = response.body ? await response.text() : "";
      throw new ServiceSaveError(
        response.status,
        message || `Failed to create or update service. Status: ${response.status}`
      );
    }
    return response.json();
  }

  const url = serviceIdOrSlug
    ? `/api/services/${serviceIdOrSlug}`
    : "/api/services";

  const { trigger, isMutating, error } = useSWRMutation(
    url,
    createOrUpdateService
  );

  return {
    createOrUpdateService: trigger,
    isMutating,
    isError: error,
  };
}

export function useArchiveSong(slug: string) {
  const { trigger, isMutating } = useSWRMutation(
    `/api/songs/${slug}`,
    (url: string) =>
      fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: true }),
      }).then((r) => r.json())
  );
  return { archiveSong: trigger, isArchiving: isMutating };
}

export function useUpdateSong(slug: string) {
  async function updateSong(
    url: string,
    { arg }: { arg: { title?: string; artist?: string | null; tagIds?: number[] } }
  ) {
    const response = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(arg),
    });
    if (!response.ok) throw new Error("Failed to update song");
    return response.json();
  }

  const { trigger } = useSWRMutation(`/api/songs/${slug}`, updateSong);
  return { updateSong: trigger };
}

export function useFetchTagGroups() {
  const { data, isLoading } = useSWR<ClientTagGroup[]>("/api/tags", (url: string) =>
    fetch(url).then((res) => res.json())
  );
  return { tagGroups: data ?? [], isLoading };
}

export function useFetchTemplates(enabled = true) {
  const { data, isLoading } = useSWR<ClientServiceTemplate[]>(
    enabled ? "/api/templates" : null,
    (url: string) => fetchJson<ClientServiceTemplate[]>(url)
  );
  return { templates: Array.isArray(data) ? data : [], isLoading };
}

export function useFetchTemplate(id: number | null) {
  const { data, isLoading } = useSWR<ClientServiceTemplate>(
    id ? `/api/templates/${id}` : null,
    (url: string) => fetch(url).then((res) => res.json())
  );
  return { template: data, isLoading };
}

export function useCreateTemplate() {
  async function createTemplate(
    url: string,
    { arg }: { arg: { name: string; items: object } }
  ) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(arg),
    });
    if (!response.ok) throw new Error("Falha ao criar modelo");
    return response.json() as Promise<ClientServiceTemplate>;
  }
  const { trigger, isMutating } = useSWRMutation("/api/templates", createTemplate);
  return { createTemplate: trigger, isCreating: isMutating };
}

export function useUpdateTemplate(id: number) {
  async function updateTemplate(
    url: string,
    { arg }: { arg: { name: string; items: object } }
  ) {
    const response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(arg),
    });
    if (!response.ok) throw new Error("Falha ao atualizar modelo");
    return response.json() as Promise<ClientServiceTemplate>;
  }
  const { trigger, isMutating } = useSWRMutation(`/api/templates/${id}`, updateTemplate);
  return { updateTemplate: trigger, isUpdating: isMutating };
}

export function useDeleteTemplate(id: number) {
  async function deleteTemplate(url: string) {
    const response = await fetch(url, { method: "DELETE" });
    if (!response.ok) throw new Error("Falha ao apagar modelo");
  }
  const { trigger, isMutating } = useSWRMutation(`/api/templates/${id}`, deleteTemplate);
  return { deleteTemplate: trigger, isDeleting: isMutating };
}

export function useFetchRecentServices() {
  const { data, error, isLoading } = useSWR<RecentServiceEntry[]>(
    "/api/services/recent",
    (url: string) => fetchJson<RecentServiceEntry[]>(url)
  );
  return {
    services: Array.isArray(data) ? data : [],
    isLoading,
    isError: error,
  };
}

/** Pessoas com conta que combinam com a busca (nome e foto), para escolher dirigente e pregador. */
export function useFetchPeople(query: string, enabled = true, kind: "leader" | "preacher" | "media" = "leader") {
  const { data, isLoading } = useSWR(
    enabled ? ["/api/people", query, kind] : null,
    ([url, q, k]: [string, string, string]) =>
      fetch(`${url}?q=${encodeURIComponent(q)}&for=${k}`).then((res) => (res.ok ? res.json() : [])),
    { keepPreviousData: true, dedupingInterval: 30_000 }
  );
  return { people: (data ?? []) as { id: string; name: string; image: string | null; recent?: boolean; me?: boolean }[], isLoading };
}
