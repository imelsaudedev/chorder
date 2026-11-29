"use client";

import { useFetchSongs } from "#api-client";
import { useViewer } from "@/components/auth/ViewerProvider";
import Text from "@/components/common/Text";
import SongListSkeleton from "@/components/song/SongList/SongListSkeleton";
import SongsTable from "@/components/song/SongsTable";
import { DEFAULT_SORT, SongSort } from "@/lib/songs-list-state";
import type { ClientSong } from "@/prisma/models";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

const SEMANTIC_MIN_QUERY_LENGTH = 4;
const SEMANTIC_DEBOUNCE_MS = 2500;

type ClientSongListProps = {
  query?: string;
  excludedSongSlugs?: string[];
  tagIds?: number[];
  sort?: SongSort;
  /** Incrementar para disparar a busca semântica imediatamente (ex.: tecla Enter). */
  semanticTrigger?: number;
};

export default function ClientSongList({
  query = "",
  excludedSongSlugs,
  tagIds,
  sort = DEFAULT_SORT,
  semanticTrigger = 0,
}: ClientSongListProps) {
  const t = useTranslations("SongForm");
  const { authenticated } = useViewer();
  const { songs, isLoading } = useFetchSongs({
    query,
    limitLines: 6,
    forceIncludeFirstLine: true,
    excludedSongSlugs,
    tagIds,
    withUsageStats: true,
  });

  const [semanticSongs, setSemanticSongs] = useState<ClientSong[]>([]);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const lastTriggerRef = useRef(semanticTrigger);
  const lastCompletedKeyRef = useRef<string | null>(null);

  const trimmedQuery = query.trim();
  const shouldRunSemantic =
    authenticated && trimmedQuery.length >= SEMANTIC_MIN_QUERY_LENGTH;

  const tagIdsKey = useMemo(() => (tagIds ?? []).join(","), [tagIds]);
  const excludedBaseKey = useMemo(
    () => (excludedSongSlugs ?? []).join(","),
    [excludedSongSlugs]
  );

  useEffect(() => {
    const isImmediate = semanticTrigger !== lastTriggerRef.current;
    lastTriggerRef.current = semanticTrigger;

    if (!shouldRunSemantic) {
      lastCompletedKeyRef.current = null;
      setSemanticSongs([]);
      setSemanticLoading(false);
      return;
    }

    const requestKey = `${trimmedQuery}|${tagIdsKey}|${excludedBaseKey}`;
    if (isImmediate && lastCompletedKeyRef.current === requestKey) {
      return;
    }

    const controller = new AbortController();
    setSemanticLoading(true);

    const delayMs = isImmediate ? 0 : SEMANTIC_DEBOUNCE_MS;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          query: trimmedQuery,
          withUsageStats: "true",
        });
        if (tagIdsKey) params.set("tagIds", tagIdsKey);
        if (excludedBaseKey) params.set("excludedSongSlugs", excludedBaseKey);

        const res = await fetch(`/api/songs/semantic-search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setSemanticSongs([]);
          return;
        }
        const data: { songs?: ClientSong[] } = await res.json();
        lastCompletedKeyRef.current = requestKey;
        setSemanticSongs(Array.isArray(data.songs) ? data.songs : []);
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setSemanticSongs([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSemanticLoading(false);
        }
      }
    }, delayMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [shouldRunSemantic, trimmedQuery, tagIdsKey, excludedBaseKey, semanticTrigger]);

  const directSlugs = useMemo(
    () => new Set((songs ?? []).map((s) => s.slug)),
    [songs]
  );

  const uniqueSemanticSongs = useMemo(
    () => semanticSongs.filter((s) => !directSlugs.has(s.slug)),
    [semanticSongs, directSlugs]
  );

  if (!songs || isLoading) {
    return <SongListSkeleton />;
  }

  const hasDirectMatches = songs.length > 0;
  const hasSemanticMatches = uniqueSemanticSongs.length > 0;

  if (!hasDirectMatches && !hasSemanticMatches && !semanticLoading) {
    return (
      <p className="py-8 text-center text-muted-foreground">{t("noSongs")}</p>
    );
  }

  return (
    <div className="space-y-8">
      {hasDirectMatches && (
        <SongsTable songs={songs} sort={sort} query={query} />
      )}

      {shouldRunSemantic && (semanticLoading || hasSemanticMatches) && (
        <section className="space-y-3" aria-label={t("semanticResultsTitle")}>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Sparkles className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" />
            <Text variant="heading-sm" as="h2" className="text-foreground">
              {t("semanticResultsTitle")}
            </Text>
            {semanticLoading && (
              <Text variant="caption" size="xs" as="span">
                {t("semanticSearching")}
              </Text>
            )}
          </div>
          {hasSemanticMatches && (
            <SongsTable
              songs={uniqueSemanticSongs}
              sort={sort}
              query={query}
              preserveOrder
            />
          )}
        </section>
      )}
    </div>
  );
}
