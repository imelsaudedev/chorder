"use client";

import Text from "@/components/common/Text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  AdminSongsMapResponse,
  MapSongPoint,
  UmapGranularity,
} from "@/lib/song-map";
import {
  type Point2D,
  cosineSimilarityPure,
  decodeEmbeddingsInt8Base64,
  findNearestNeighborsLocal,
  getClusterColor,
  kMeansCosine,
  project3DTo2D,
} from "@/lib/song-map-math";
import { cn } from "@/lib/utils";
import {
  Box,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  FormEvent,
  PointerEvent,
  WheelEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

type ColorMode = "clusters768" | "tagGroup" | "usage";

const SVG_W = 800;
const SVG_H = 540;
const PAD_X = 64;
const PAD_Y = 52;
const THEME_SIMILARITY_THRESHOLD = 0.52;

type NeighborSong = {
  id: number;
  slug: string;
  title: string;
  artist: string | null;
  score: number;
};

function usageColor(count: number, maxCount: number): string {
  if (count === 0) return "#94a3b8";
  const ratio = maxCount > 0 ? Math.min(1, count / maxCount) : 0;
  if (ratio < 0.25) return "#38bdf8";
  if (ratio < 0.6) return "#2563eb";
  return "#7c3aed";
}

interface SongsMapClientProps {
  initialData: AdminSongsMapResponse;
}

export default function SongsMapClient({ initialData }: SongsMapClientProps) {
  const t = useTranslations("AdminSongsMap");

  const [points, setPoints] = useState<MapSongPoint[]>(initialData.points);
  const [embeddingsPayload, setEmbeddingsPayload] = useState<{
    base64: string;
    dims: number;
  }>({
    base64: initialData.embeddingsInt8Base64,
    dims: initialData.embeddingDims,
  });
  const [k, setK] = useState<number>(initialData.k);
  const [dims, setDims] = useState<2 | 3>(initialData.dims);
  const [granularity, setGranularity] = useState<UmapGranularity>(
    initialData.granularity
  );
  const [isLoadingMap, setIsLoadingMap] = useState(false);

  const [colorMode, setColorMode] = useState<ColorMode>("clusters768");
  const [selectedTagGroupId, setSelectedTagGroupId] = useState<number | null>(
    initialData.tagGroups[0]?.id ?? null
  );

  // Group labels & AI naming
  const [showGroupLabels, setShowGroupLabels] = useState(true);
  const [aiClusterLabels, setAiClusterLabels] = useState<Record<string, string>>(
    {}
  );
  const [isLabelingAI, setIsLabelingAI] = useState(false);

  // Text & Semantic theme highlight state
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchingTheme, setIsSearchingTheme] = useState(false);
  const [themeHighlight, setThemeHighlight] = useState<{
    query: string;
    scoresBySongId: Map<number, number>;
  } | null>(null);

  // Interaction state
  const [activeLegendKey, setActiveLegendKey] = useState<string | null>(null);
  const [hoveredSongId, setHoveredSongId] = useState<number | null>(null);
  const [selectedSongId, setSelectedSongId] = useState<number | null>(null);
  const [neighbors, setNeighbors] = useState<NeighborSong[]>([]);
  const [loadingNeighbors, setLoadingNeighbors] = useState(false);

  // Batch & single tagging state
  const [checkedSongIds, setCheckedSongIds] = useState<Set<number>>(new Set());
  const [batchTagId, setBatchTagId] = useState<string>(
    initialData.tagGroups[0]?.tags[0]?.id
      ? String(initialData.tagGroups[0].tags[0].id)
      : ""
  );
  const [detailTagId, setDetailTagId] = useState<string>("");
  const [isApplyingTags, setIsApplyingTags] = useState(false);

  // Pan/Zoom (2D) & Orbit Rotation (3D)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.32);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    yaw: number;
    pitch: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const is3DActive = dims === 3;

  const tagById = useMemo(() => {
    const map = new Map<number, { name: string; color: string; groupId: number }>();
    for (const g of initialData.tagGroups) {
      for (const tag of g.tags) {
        map.set(tag.id, {
          name: tag.name,
          color: tag.color || g.color || "#64748b",
          groupId: g.id,
        });
      }
    }
    return map;
  }, [initialData.tagGroups]);

  const maxUsage = useMemo(
    () => points.reduce((acc, p) => Math.max(acc, p.usageCount), 0),
    [points]
  );

  // Decode quantized Int8 embeddings once in browser memory (~460 KB)
  const localEmbeddings = useMemo(
    () =>
      decodeEmbeddingsInt8Base64(
        embeddingsPayload.base64,
        points.length,
        embeddingsPayload.dims
      ),
    [embeddingsPayload.base64, embeddingsPayload.dims, points.length]
  );

  const clusters768 = useMemo(() => {
    if (localEmbeddings.length === points.length && localEmbeddings.length > 0) {
      return kMeansCosine(localEmbeddings, k);
    }
    return points.map((p) => p.cluster768);
  }, [localEmbeddings, points, k]);

  const displayCoords = useMemo(() => {
    if (!is3DActive) {
      return points.map((p) => ({ x: p.umapX, y: p.umapY, z: 0, depth: 1 }));
    }
    return points.map((p) =>
      project3DTo2D({ x: p.umapX, y: p.umapY, z: p.umapZ }, yaw, pitch)
    );
  }, [is3DActive, points, yaw, pitch]);

  const pointMeta = useMemo(() => {
    const selectedGroup = initialData.tagGroups.find(
      (g) => g.id === selectedTagGroupId
    );
    const groupTagIds = new Set(selectedGroup?.tags.map((t) => t.id) ?? []);

    return points.map((p, idx) => {
      if (colorMode === "clusters768") {
        const c = clusters768[idx] ?? p.cluster768;
        const key = `c768:${k}:${c}`;
        return {
          color: getClusterColor(c),
          groupKey: key,
          groupLabel: aiClusterLabels[key] || t("clusterLabel", { index: c + 1 }),
        };
      }
      if (colorMode === "tagGroup") {
        const matchedTagId = p.tagIds.find((id) => groupTagIds.has(id));
        if (matchedTagId !== undefined) {
          const tag = tagById.get(matchedTagId);
          return {
            color: tag?.color ?? "#64748b",
            groupKey: `tag:${matchedTagId}`,
            groupLabel: tag?.name ?? t("untagged"),
          };
        }
        return {
          color: "#94a3b8",
          groupKey: "tag:none",
          groupLabel: t("untagged"),
        };
      }
      const bucket =
        p.usageCount === 0
          ? "usage:0"
          : p.usageCount <= 2
            ? "usage:low"
            : p.usageCount <= 6
              ? "usage:med"
              : "usage:high";
      const label =
        bucket === "usage:0"
          ? t("usageNever")
          : bucket === "usage:low"
            ? t("usageLow")
            : bucket === "usage:med"
              ? t("usageMedium")
              : t("usageHigh");
      return {
        color: usageColor(p.usageCount, maxUsage),
        groupKey: bucket,
        groupLabel: label,
      };
    });
  }, [
    points,
    colorMode,
    k,
    clusters768,
    selectedTagGroupId,
    initialData.tagGroups,
    tagById,
    maxUsage,
    aiClusterLabels,
    t,
  ]);

  const legendItems = useMemo(() => {
    const counts = new Map<
      string,
      { key: string; label: string; color: string; count: number }
    >();
    for (const meta of pointMeta) {
      const existing = counts.get(meta.groupKey);
      if (existing) {
        existing.count++;
      } else {
        counts.set(meta.groupKey, {
          key: meta.groupKey,
          label: meta.groupLabel,
          color: meta.color,
          count: 1,
        });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [pointMeta]);

  const groupCentroids = useMemo(() => {
    if (!showGroupLabels) return [];
    const acc = new Map<
      string,
      { key: string; label: string; color: string; sumX: number; sumY: number; count: number }
    >();
    for (let i = 0; i < points.length; i++) {
      const meta = pointMeta[i];
      if (activeLegendKey && meta.groupKey !== activeLegendKey) continue;
      if (meta.groupKey === "tag:none") continue;
      const coord = displayCoords[i];
      const existing = acc.get(meta.groupKey);
      if (existing) {
        existing.sumX += coord.x;
        existing.sumY += coord.y;
        existing.count++;
      } else {
        acc.set(meta.groupKey, {
          key: meta.groupKey,
          label: meta.groupLabel,
          color: meta.color,
          sumX: coord.x,
          sumY: coord.y,
          count: 1,
        });
      }
    }
    return Array.from(acc.values())
      .filter((g) => g.count >= 2)
      .map((g) => ({
        key: g.key,
        label: g.label,
        color: g.color,
        x: g.sumX / g.count,
        y: g.sumY / g.count,
        count: g.count,
      }));
  }, [showGroupLabels, points.length, pointMeta, displayCoords, activeLegendKey]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchingIds = useMemo(() => {
    if (themeHighlight) {
      return new Set(themeHighlight.scoresBySongId.keys());
    }
    if (!normalizedSearch) return null;
    const set = new Set<number>();
    for (const p of points) {
      if (
        p.title.toLowerCase().includes(normalizedSearch) ||
        (p.artist && p.artist.toLowerCase().includes(normalizedSearch))
      ) {
        set.add(p.id);
      }
    }
    return set;
  }, [points, normalizedSearch, themeHighlight]);

  const filteredSongsList = useMemo(() => {
    if (!activeLegendKey && !matchingIds) return [];
    const list: Array<{
      song: MapSongPoint;
      meta: (typeof pointMeta)[number];
      themeScore?: number;
    }> = [];
    for (let i = 0; i < points.length; i++) {
      const song = points[i];
      const meta = pointMeta[i];
      if (activeLegendKey && meta.groupKey !== activeLegendKey) continue;
      if (matchingIds && !matchingIds.has(song.id)) continue;
      list.push({
        song,
        meta,
        themeScore: themeHighlight?.scoresBySongId.get(song.id),
      });
    }
    if (themeHighlight) {
      return list.sort((a, b) => (b.themeScore ?? 0) - (a.themeScore ?? 0));
    }
    return list.sort((a, b) => a.song.title.localeCompare(b.song.title, "pt-BR"));
  }, [points, pointMeta, activeLegendKey, matchingIds, themeHighlight]);

  const activeLegendLabel = useMemo(() => {
    if (!activeLegendKey) return null;
    return legendItems.find((i) => i.key === activeLegendKey)?.label ?? null;
  }, [activeLegendKey, legendItems]);

  useEffect(() => {
    setCheckedSongIds(new Set(filteredSongsList.map((item) => item.song.id)));
  }, [filteredSongsList]);

  const applyTagMutation = async (
    songIds: number[],
    tagId: number,
    action: "add" | "remove"
  ) => {
    if (isApplyingTags || songIds.length === 0) return;
    setIsApplyingTags(true);
    try {
      const res = await fetch("/api/admin/songs/batch-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songIds, tagId, action }),
      });
      if (!res.ok) {
        toast.error(t("tagUpdateError"));
        return;
      }
      const data: {
        songIds: number[];
        tagId: number;
        action: "add" | "remove";
        disconnectedTagIds: number[];
      } = await res.json();

      const updatedSet = new Set(data.songIds);
      const removedSet = new Set(data.disconnectedTagIds);
      setPoints((prev) =>
        prev.map((p) => {
          if (!updatedSet.has(p.id)) return p;
          if (data.action === "add") {
            const nextTags = p.tagIds.filter((id) => !removedSet.has(id));
            if (!nextTags.includes(data.tagId)) nextTags.push(data.tagId);
            return { ...p, tagIds: nextTags };
          }
          return { ...p, tagIds: p.tagIds.filter((id) => id !== data.tagId) };
        })
      );

      const tagName = tagById.get(tagId)?.name ?? "";
      toast.success(
        action === "add"
          ? t("tagAddedToast", { tag: tagName, count: data.songIds.length })
          : t("tagRemovedToast", { tag: tagName })
      );
    } catch {
      toast.error(t("tagUpdateError"));
    } finally {
      setIsApplyingTags(false);
    }
  };

  const handleSemanticThemeSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setThemeHighlight(null);
      return;
    }
    if (!initialData.configured || localEmbeddings.length !== points.length) {
      return;
    }

    setIsSearchingTheme(true);
    try {
      const res = await fetch("/api/admin/songs/map/search-vector", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      if (!res.ok) {
        toast.error(
          res.status === 429 ? t("rateLimitError") : t("themeSearchError")
        );
        return;
      }
      const data: { vector: number[]; query: string } = await res.json();
      const scores = new Map<number, number>();
      for (let i = 0; i < points.length; i++) {
        const sim = cosineSimilarityPure(data.vector, localEmbeddings[i]);
        if (sim >= THEME_SIMILARITY_THRESHOLD) {
          scores.set(points[i].id, sim);
        }
      }
      setActiveLegendKey(null);
      setThemeHighlight({ query: data.query, scoresBySongId: scores });
    } catch {
      toast.error(t("themeSearchError"));
    } finally {
      setIsSearchingTheme(false);
    }
  };

  const selectedSong = useMemo(
    () => points.find((p) => p.id === selectedSongId) ?? null,
    [points, selectedSongId]
  );

  const hoveredSong = useMemo(() => {
    const idx = points.findIndex((p) => p.id === hoveredSongId);
    if (idx === -1) return null;
    return { point: points[idx], meta: pointMeta[idx] };
  }, [points, pointMeta, hoveredSongId]);

  const renderIndices = useMemo(() => {
    const indices = points.map((_, i) => i);
    if (is3DActive) {
      indices.sort((a, b) => displayCoords[a].z - displayCoords[b].z);
    }
    return indices;
  }, [points, is3DActive, displayCoords]);

  useEffect(() => {
    if (selectedSongId === null) {
      setNeighbors([]);
      setLoadingNeighbors(false);
      return;
    }

    if (localEmbeddings.length === points.length && localEmbeddings.length > 0) {
      const targetIdx = points.findIndex((p) => p.id === selectedSongId);
      if (targetIdx !== -1) {
        const local = findNearestNeighborsLocal(localEmbeddings, targetIdx, 5);
        setNeighbors(
          local.map(({ index, score }) => ({
            id: points[index].id,
            slug: points[index].slug,
            title: points[index].title,
            artist: points[index].artist,
            score,
          }))
        );
        setLoadingNeighbors(false);
        return;
      }
    }

    const controller = new AbortController();
    setLoadingNeighbors(true);
    fetch(`/api/admin/songs/map/neighbors?songId=${selectedSongId}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : { neighbors: [] }))
      .then((data: { neighbors?: NeighborSong[] }) => {
        setNeighbors(Array.isArray(data.neighbors) ? data.neighbors : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setNeighbors([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingNeighbors(false);
      });

    return () => controller.abort();
  }, [selectedSongId, localEmbeddings, points]);

  const fetchMapData = async (next: {
    k: number;
    dims: 2 | 3;
    granularity: UmapGranularity;
  }) => {
    setIsLoadingMap(true);
    try {
      const params = new URLSearchParams({
        k: String(next.k),
        dims: String(next.dims),
        granularity: next.granularity,
      });
      const res = await fetch(`/api/admin/songs/map?${params.toString()}`);
      if (!res.ok) throw new Error("Failed");
      const data: AdminSongsMapResponse = await res.json();
      setPoints(data.points);
      setEmbeddingsPayload({
        base64: data.embeddingsInt8Base64,
        dims: data.embeddingDims,
      });
    } catch {
      toast.error(t("clusterError"));
    } finally {
      setIsLoadingMap(false);
    }
  };

  const handleChangeDims = (nextDims: 2 | 3) => {
    if (nextDims === dims) return;
    setDims(nextDims);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    void fetchMapData({ k, dims: nextDims, granularity });
  };

  const handleChangeGranularity = (nextGran: UmapGranularity) => {
    if (nextGran === granularity) return;
    setGranularity(nextGran);
    void fetchMapData({ k, dims, granularity: nextGran });
  };

  const handleLabelClustersAI = async () => {
    if (isLabelingAI || !initialData.configured) return;
    if (colorMode !== "clusters768") return;

    const grouped = new Map<string, string[]>();
    for (let i = 0; i < points.length; i++) {
      const key = pointMeta[i].groupKey;
      const list = grouped.get(key) ?? [];
      if (list.length < 8) {
        list.push(points[i].title);
        grouped.set(key, list);
      }
    }

    const groups = Array.from(grouped.entries()).map(([key, titles]) => ({
      key,
      titles,
    }));
    if (groups.length === 0) return;

    setIsLabelingAI(true);
    try {
      const res = await fetch("/api/admin/songs/map/label-clusters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groups }),
      });
      if (!res.ok) {
        toast.error(res.status === 429 ? t("rateLimitError") : t("aiLabelError"));
        return;
      }
      const data: { labels?: Record<string, string> } = await res.json();
      if (data.labels) {
        setAiClusterLabels((prev) => ({ ...prev, ...data.labels }));
        toast.success(t("aiLabelSuccess"));
      }
    } catch {
      toast.error(t("aiLabelError"));
    } finally {
      setIsLabelingAI(false);
    }
  };

  const toSvg = (p: Point2D) => ({
    sx: PAD_X + ((p.x + 1) / 2) * (SVG_W - PAD_X * 2),
    sy: PAD_Y + ((1 - p.y) / 2) * (SVG_H - PAD_Y * 2),
  });

  const handleWheel = (e: WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setZoom((prev) => Math.max(0.7, Math.min(8, prev * factor)));
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).dataset.songPoint === "true") return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      yaw,
      pitch,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!isDragging || !dragStartRef.current || !svgRef.current) return;
    if (is3DActive) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setYaw(dragStartRef.current.yaw + dx * 0.008);
      setPitch(
        Math.max(
          -Math.PI / 2 + 0.05,
          Math.min(Math.PI / 2 - 0.05, dragStartRef.current.pitch + dy * 0.008)
        )
      );
      return;
    }
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = SVG_W / Math.max(1, rect.width);
    const scaleY = SVG_H / Math.max(1, rect.height);
    const dx = (e.clientX - dragStartRef.current.x) * scaleX;
    const dy = (e.clientY - dragStartRef.current.y) * scaleY;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  if (points.length === 0) {
    return (
      <div className="max-w-xl rounded-xl border border-border bg-card p-8 text-center space-y-3">
        <Compass className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <Text variant="heading-md" as="h2">
          {t("emptyTitle")}
        </Text>
        <Text variant="caption" as="p">
          {t("emptyDescription")}
        </Text>
        <div className="pt-2">
          <Button asChild>
            <Link href="/admin/embeddings">
              <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("goToEmbeddings")}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Row 1: 2D/3D, UMAP structure, and text/semantic theme highlight */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-1">
            <button
              type="button"
              disabled={isLoadingMap}
              onClick={() => handleChangeDims(2)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                dims === 2
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              2D
            </button>
            <button
              type="button"
              disabled={isLoadingMap}
              onClick={() => handleChangeDims(3)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                dims === 3
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Box className="h-3 w-3" aria-hidden="true" />
              3D
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{t("granularityLabel")}</span>
            <select
              value={granularity}
              disabled={isLoadingMap}
              onChange={(e) =>
                handleChangeGranularity(e.target.value as UmapGranularity)
              }
              className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground"
            >
              <option value="local">{t("granularityLocal")}</option>
              <option value="balanced">{t("granularityBalanced")}</option>
              <option value="global">{t("granularityGlobal")}</option>
            </select>
          </label>

          <Text variant="caption" size="xs" as="span">
            {t("indexedCount", {
              indexed: initialData.indexedSongs,
              total: initialData.totalSongs,
            })}
          </Text>

          {isLoadingMap && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>

        <form
          onSubmit={handleSemanticThemeSearch}
          className="flex w-full sm:w-auto items-center gap-1.5"
        >
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (themeHighlight) setThemeHighlight(null);
              }}
              placeholder={t("highlightPlaceholder")}
              className="h-8 pl-8 text-xs"
            />
          </div>
          {initialData.configured && (
            <Button
              type="submit"
              size="sm"
              variant={themeHighlight ? "secondary" : "outline"}
              disabled={isSearchingTheme || searchQuery.trim().length < 2}
              title={t("searchThemeTooltip")}
              className="h-8 shrink-0 px-2.5 text-xs"
            >
              {isSearchingTheme ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              )}
              {t("searchThemeButton")}
            </Button>
          )}
        </form>
      </div>

      {/* Row 2: Coloring, Cluster K slider, Group labels toggle, AI Naming */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface-subtle/50 px-3.5 py-2.5">
        <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>{t("colorBy")}</span>
          <select
            value={colorMode}
            onChange={(e) => {
              setColorMode(e.target.value as ColorMode);
              setActiveLegendKey(null);
            }}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground"
          >
            <option value="clusters768">{t("colorClusters768")}</option>
            {initialData.tagGroups.length > 0 && (
              <option value="tagGroup">{t("colorTagGroup")}</option>
            )}
            <option value="usage">{t("colorUsage")}</option>
          </select>
        </label>

        {colorMode === "clusters768" && (
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("clustersCount")}</span>
            <input
              type="range"
              min={2}
              max={30}
              step={1}
              value={k}
              onChange={(e) => {
                setK(parseInt(e.target.value, 10));
                setActiveLegendKey(null);
              }}
              className="h-1.5 w-24 accent-secondary cursor-pointer"
              aria-label={t("clustersCount")}
            />
            <span className="w-6 tabular-nums font-semibold text-foreground">
              {k}
            </span>
          </label>
        )}

        {colorMode === "tagGroup" && initialData.tagGroups.length > 0 && (
          <select
            value={selectedTagGroupId ?? ""}
            onChange={(e) => {
              setSelectedTagGroupId(parseInt(e.target.value, 10));
              setActiveLegendKey(null);
            }}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground"
          >
            {initialData.tagGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={() => setShowGroupLabels((v) => !v)}
            aria-pressed={showGroupLabels}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors cursor-pointer",
              showGroupLabels
                ? "border-secondary/40 bg-secondary/10 font-medium text-secondary"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            {t("toggleGroupLabels")}
          </button>

          {colorMode === "clusters768" && initialData.configured && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isLabelingAI}
              onClick={handleLabelClustersAI}
              className="h-8 text-xs"
            >
              {isLabelingAI ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              )}
              {t("labelClustersAI")}
            </Button>
          )}
        </div>
      </div>

      {/* Map + Details Grid */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            {is3DActive && (
              <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-md border border-border bg-card/85 px-2.5 py-1 text-[11px] text-muted-foreground backdrop-blur-xs">
                {t("dragToRotate3D")}
              </div>
            )}

            <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-border bg-card/90 p-1 backdrop-blur-xs">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={t("zoomIn")}
                onClick={() => setZoom((z) => Math.min(8, z * 1.3))}
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={t("zoomOut")}
                onClick={() => setZoom((z) => Math.max(0.7, z / 1.3))}
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={t("resetZoom")}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  setYaw(0.55);
                  setPitch(0.32);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={cn(
                "block h-[420px] sm:h-[520px] w-full select-none touch-none",
                isDragging ? "cursor-grabbing" : "cursor-grab"
              )}
              role="img"
              aria-label={t("title")}
            >
              <g
                transform={`translate(${SVG_W / 2 + pan.x}, ${SVG_H / 2 + pan.y}) scale(${zoom}) translate(${-SVG_W / 2}, ${-SVG_H / 2})`}
              >
                {renderIndices.map((idx) => {
                  const song = points[idx];
                  const coord = displayCoords[idx];
                  const { sx, sy } = toSvg(coord);
                  const meta = pointMeta[idx];
                  const isSelected = song.id === selectedSongId;
                  const isHovered = song.id === hoveredSongId;
                  const matchesLegend =
                    !activeLegendKey || meta.groupKey === activeLegendKey;
                  const matchesSearch = !matchingIds || matchingIds.has(song.id);
                  const dimmed = !matchesLegend || !matchesSearch;
                  const depthScale = is3DActive ? coord.depth : 1;
                  const baseR =
                    (isSelected
                      ? 7.5
                      : isHovered
                        ? 6.5
                        : matchingIds?.has(song.id)
                          ? 6
                          : 4.5) * depthScale;

                  return (
                    <g
                      key={song.id}
                      transform={`translate(${sx}, ${sy})`}
                      style={{
                        transition:
                          isDragging || is3DActive
                            ? undefined
                            : "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                    >
                      <circle
                        data-song-point="true"
                        r={baseR / Math.sqrt(zoom)}
                        fill={meta.color}
                        fillOpacity={
                          dimmed
                            ? 0.12
                            : isSelected || isHovered
                              ? 1
                              : Math.min(0.95, 0.72 * depthScale + 0.15)
                        }
                        stroke={isSelected ? "var(--foreground)" : "var(--card)"}
                        strokeWidth={(isSelected ? 2 : 0.8) / Math.sqrt(zoom)}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredSongId(song.id)}
                        onMouseLeave={() =>
                          setHoveredSongId((prev) =>
                            prev === song.id ? null : prev
                          )
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSongId(song.id);
                          setActiveLegendKey(meta.groupKey);
                        }}
                      />
                    </g>
                  );
                })}

                {showGroupLabels &&
                  groupCentroids.map((g) => {
                    const { sx, sy } = toSvg(g);
                    const fontSize = 11 / Math.sqrt(zoom);
                    return (
                      <g
                        key={g.key}
                        transform={`translate(${sx}, ${sy})`}
                        className="pointer-events-none"
                      >
                        <text
                          textAnchor="middle"
                          fontSize={fontSize}
                          fontWeight={600}
                          fill={g.color}
                          style={{
                            paintOrder: "stroke",
                            stroke: "var(--card)",
                            strokeWidth: 4 / Math.sqrt(zoom),
                            strokeLinejoin: "round",
                          }}
                        >
                          {g.label}
                        </text>
                      </g>
                    );
                  })}
              </g>
            </svg>

            {hoveredSong && (
              <div className="pointer-events-none absolute bottom-3 left-3 max-w-xs rounded-lg border border-border bg-card/95 px-3 py-2 shadow-md backdrop-blur-xs">
                <p className="truncate text-xs font-semibold text-foreground">
                  {hoveredSong.point.title}
                </p>
                {hoveredSong.point.artist && (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {hoveredSong.point.artist}
                  </p>
                )}
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: hoveredSong.meta.color }}
                  />
                  <span className="truncate">{hoveredSong.meta.groupLabel}</span>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Legend */}
          <div className="flex flex-wrap items-center gap-1.5">
            {legendItems.map((item) => {
              const active = activeLegendKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setActiveLegendKey((prev) =>
                      prev === item.key ? null : item.key
                    )
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                    active
                      ? "border-foreground bg-surface-muted font-semibold text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.label}</span>
                  <span className="tabular-nums opacity-70">({item.count})</span>
                </button>
              );
            })}
          </div>

          {/* Filtered songs list below the map */}
          {(activeLegendKey !== null || matchingIds !== null) && (
            <section className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <Text variant="heading-sm" as="h3">
                    {themeHighlight
                      ? t("filteredThemeTitle", {
                          query: themeHighlight.query,
                          count: filteredSongsList.length,
                        })
                      : activeLegendLabel
                        ? t("filteredGroupTitle", {
                            group: activeLegendLabel,
                            count: filteredSongsList.length,
                          })
                        : t("filteredSearchTitle", {
                            count: filteredSongsList.length,
                          })}
                  </Text>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    setActiveLegendKey(null);
                    setSearchQuery("");
                    setThemeHighlight(null);
                  }}
                >
                  <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  {t("clearFilter")}
                </Button>
              </div>

              {filteredSongsList.length === 0 ? (
                <Text variant="caption" size="xs" as="p">
                  {t("noFilteredSongs")}
                </Text>
              ) : (
                <>
                  {initialData.tagGroups.some((g) => g.tags.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-subtle/60 px-3 py-2">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <button
                          type="button"
                          onClick={() =>
                            setCheckedSongIds(
                              new Set(filteredSongsList.map((i) => i.song.id))
                            )
                          }
                          className="hover:text-foreground hover:underline cursor-pointer"
                        >
                          {t("selectAll")}
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => setCheckedSongIds(new Set())}
                          className="hover:text-foreground hover:underline cursor-pointer"
                        >
                          {t("selectNone")}
                        </button>
                      </div>

                      <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                        <select
                          value={batchTagId}
                          onChange={(e) => setBatchTagId(e.target.value)}
                          disabled={isApplyingTags}
                          aria-label={t("chooseTagLabel")}
                          className="h-8 max-w-[220px] rounded-md border border-border bg-card px-2 text-xs text-foreground"
                        >
                          {initialData.tagGroups.map((g) =>
                            g.tags.length > 0 ? (
                              <optgroup key={g.id} label={g.name}>
                                {g.tags.map((tag) => (
                                  <option key={tag.id} value={tag.id}>
                                    {tag.name}
                                  </option>
                                ))}
                              </optgroup>
                            ) : null
                          )}
                        </select>

                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            isApplyingTags ||
                            checkedSongIds.size === 0 ||
                            !batchTagId
                          }
                          onClick={() =>
                            void applyTagMutation(
                              Array.from(checkedSongIds),
                              parseInt(batchTagId, 10),
                              "add"
                            )
                          }
                          className="h-8 text-xs"
                        >
                          {isApplyingTags ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {t("applyTagToSelected", {
                            count: checkedSongIds.size,
                          })}
                        </Button>
                      </div>
                    </div>
                  )}

                  <ul className="grid gap-2 sm:grid-cols-2">
                    {filteredSongsList.map(({ song, meta, themeScore }) => {
                      const isSelected = song.id === selectedSongId;
                      const isChecked = checkedSongIds.has(song.id);
                      return (
                        <li
                          key={song.id}
                          className={cn(
                            "rounded-lg border px-3 py-2 text-xs transition-colors space-y-1.5",
                            isSelected
                              ? "border-foreground bg-surface-muted/70"
                              : "border-border bg-surface-subtle/40 hover:bg-surface-subtle"
                          )}
                        >
                          <div className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                setCheckedSongIds((prev) => {
                                  const next = new Set(prev);
                                  if (e.target.checked) next.add(song.id);
                                  else next.delete(song.id);
                                  return next;
                                });
                              }}
                              aria-label={song.title}
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-secondary cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setSelectedSongId(song.id)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{ backgroundColor: meta.color }}
                                />
                                <span className="truncate font-medium text-foreground">
                                  {song.title}
                                </span>
                                {themeScore !== undefined && (
                                  <span className="ml-auto shrink-0 tabular-nums text-[10px] text-secondary font-medium">
                                    {Math.round(themeScore * 100)}%
                                  </span>
                                )}
                              </div>
                              {song.artist && (
                                <p className="truncate pl-3.5 text-[11px] text-muted-foreground">
                                  {song.artist}
                                </p>
                              )}
                            </button>
                            <Link
                              href={`/songs/${song.slug}`}
                              aria-label={t("openSong")}
                              className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-card hover:text-foreground transition-colors"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </div>

                          <div className="flex flex-wrap items-center gap-1 pl-5">
                            {song.tagIds.length > 0 ? (
                              song.tagIds.map((id) => {
                                const tag = tagById.get(id);
                                if (!tag) return null;
                                return (
                                  <span
                                    key={id}
                                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10px] text-foreground"
                                  >
                                    <span
                                      className="h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: tag.color }}
                                    />
                                    <span>{tag.name}</span>
                                    <button
                                      type="button"
                                      disabled={isApplyingTags}
                                      aria-label={t("removeTagAria", {
                                        tag: tag.name,
                                      })}
                                      onClick={() =>
                                        void applyTagMutation(
                                          [song.id],
                                          id,
                                          "remove"
                                        )
                                      }
                                      className="ml-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                                    >
                                      <X className="h-2.5 w-2.5" />
                                    </button>
                                  </span>
                                );
                              })
                            ) : (
                              <span className="text-[10px] text-muted-foreground/70">
                                {t("untagged")}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>

        {/* Selected Song Detail Panel */}
        <aside className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4 self-start">
          {!selectedSong ? (
            <div className="py-8 text-center space-y-2">
              <Compass
                className="mx-auto h-6 w-6 text-muted-foreground/60"
                aria-hidden="true"
              />
              <Text variant="caption" as="p">
                {t("selectSongHint")}
              </Text>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <Text variant="heading-md" as="h3" className="leading-snug">
                    {selectedSong.title}
                  </Text>
                  <button
                    type="button"
                    aria-label={t("closeDetails")}
                    onClick={() => setSelectedSongId(null)}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {selectedSong.artist && (
                  <Text variant="caption" as="p">
                    {selectedSong.artist}
                  </Text>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {selectedSong.tagIds.map((id) => {
                    const tag = tagById.get(id);
                    if (!tag) return null;
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-foreground"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: tag.color }}
                        />
                        {tag.name}
                        <button
                          type="button"
                          disabled={isApplyingTags}
                          aria-label={t("removeTagAria", { tag: tag.name })}
                          onClick={() =>
                            void applyTagMutation([selectedSong.id], id, "remove")
                          }
                          className="ml-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                  {selectedSong.tagIds.length === 0 && (
                    <Text variant="caption" size="xs" as="span">
                      {t("untagged")}
                    </Text>
                  )}
                </div>

                {initialData.tagGroups.some((g) => g.tags.length > 0) && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={detailTagId}
                      onChange={(e) => setDetailTagId(e.target.value)}
                      disabled={isApplyingTags}
                      aria-label={t("addTagPlaceholder")}
                      className="h-7 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-xs text-foreground"
                    >
                      <option value="">{t("addTagPlaceholder")}</option>
                      {initialData.tagGroups.map((g) =>
                        g.tags.length > 0 ? (
                          <optgroup key={g.id} label={g.name}>
                            {g.tags.map((tag) => (
                              <option key={tag.id} value={tag.id}>
                                {tag.name}
                              </option>
                            ))}
                          </optgroup>
                        ) : null
                      )}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isApplyingTags || !detailTagId}
                      onClick={() => {
                        const id = parseInt(detailTagId, 10);
                        if (!Number.isNaN(id)) {
                          void applyTagMutation([selectedSong.id], id, "add");
                          setDetailTagId("");
                        }
                      }}
                      className="h-7 px-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>

              <Text variant="caption" size="xs" as="p">
                {t("usageCountLabel", { count: selectedSong.usageCount })}
              </Text>

              <Button asChild size="sm" variant="outline" className="w-full">
                <Link href={`/songs/${selectedSong.slug}`}>
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {t("openSong")}
                </Link>
              </Button>

              <div className="border-t border-border pt-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("similarSongsTitle")}
                </p>
                {loadingNeighbors ? (
                  <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("loadingSimilar")}
                  </div>
                ) : neighbors.length === 0 ? (
                  <Text variant="caption" size="xs" as="p">
                    {t("noSimilarSongs")}
                  </Text>
                ) : (
                  <ul className="space-y-1.5">
                    {neighbors.map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedSongId(n.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-surface-subtle transition-colors cursor-pointer"
                        >
                          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                            {n.title}
                          </span>
                          <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
                            {Math.round(n.score * 100)}%
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
