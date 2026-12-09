"use client";

import Text from "@/components/common/Text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminSongsMapResponse, MapSongPoint } from "@/lib/song-map";
import {
  CLUSTER_PALETTE,
  type Point2D,
  assignQuadrants2D,
  kMeansEuclidean2D,
} from "@/lib/song-map-math";
import { cn } from "@/lib/utils";
import {
  ArrowLeftRight,
  Compass,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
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

type ProjectionMode = "umap" | "axes";
type ColorMode = "clusters768" | "clusters2d" | "quadrants" | "tagGroup" | "usage";

type AxisPreset = {
  id: string;
  labelKey: "presetEmotionFocus" | "presetGraceMajesty" | "presetTempoMood";
  xPos: string;
  xNeg?: string;
  yPos: string;
  yNeg?: string;
};

const AXIS_PRESETS: AxisPreset[] = [
  {
    id: "emotion-focus",
    labelKey: "presetEmotionFocus",
    xNeg: "lamento, dor, consolo",
    xPos: "alegria, celebração, festa",
    yNeg: "oração íntima, pessoal, devocional",
    yPos: "majestade, proclamação congregacional",
  },
  {
    id: "grace-majesty",
    labelKey: "presetGraceMajesty",
    xPos: "graça, perdão, cruz, misericórdia",
    yPos: "majestade, glória, poder, santidade",
  },
  {
    id: "tempo-mood",
    labelKey: "presetTempoMood",
    xNeg: "calma, reflexão, silêncio",
    xPos: "celebração, júbilo, louvor vibrante",
    yNeg: "súplica, clamor, arrependimento",
    yPos: "gratidão, confiança, esperança",
  },
];

const K_OPTIONS = [4, 6, 8, 10, 12];
const SVG_W = 800;
const SVG_H = 540;
const PAD_X = 64;
const PAD_Y = 52;

type NeighborSong = {
  id: number;
  slug: string;
  title: string;
  artist: string | null;
  score: number;
};

function usageColor(count: number, maxCount: number): string {
  if (count === 0) return "#94a3b8"; // muted slate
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
  const [k, setK] = useState<number>(initialData.k);
  const [isUpdatingK, setIsUpdatingK] = useState(false);

  const [projectionMode, setProjectionMode] = useState<ProjectionMode>("umap");
  const [colorMode, setColorMode] = useState<ColorMode>("clusters768");
  const [selectedTagGroupId, setSelectedTagGroupId] = useState<number | null>(
    initialData.tagGroups[0]?.id ?? null
  );

  // Free axes state
  const [xPos, setXPos] = useState("");
  const [xNeg, setXNeg] = useState("");
  const [showXNeg, setShowXNeg] = useState(false);
  const [yPos, setYPos] = useState("");
  const [yNeg, setYNeg] = useState("");
  const [showYNeg, setShowYNeg] = useState(false);
  const [isProjecting, setIsProjecting] = useState(false);
  const [projectedCoords, setProjectedCoords] = useState<Record<
    number,
    Point2D
  > | null>(null);
  const [activeAxesLabels, setActiveAxesLabels] = useState<{
    xPos: string;
    xNeg: string | null;
    yPos: string;
    yNeg: string | null;
  } | null>(null);

  // Interaction state
  const [searchQuery, setSearchQuery] = useState("");
  const [activeLegendKey, setActiveLegendKey] = useState<string | null>(null);
  const [hoveredSongId, setHoveredSongId] = useState<number | null>(null);
  const [selectedSongId, setSelectedSongId] = useState<number | null>(null);
  const [neighbors, setNeighbors] = useState<NeighborSong[]>([]);
  const [loadingNeighbors, setLoadingNeighbors] = useState(false);

  // Pan & Zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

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

  // Current 2D coordinates in [-1, 1]
  const activeCoords = useMemo(() => {
    return points.map((p) => {
      if (projectionMode === "axes" && projectedCoords?.[p.id]) {
        return projectedCoords[p.id];
      }
      return { x: p.umapX, y: p.umapY };
    });
  }, [points, projectionMode, projectedCoords]);

  // Client-side 2D K-Means & Quadrants on the active 2D coordinates
  const clusters2d = useMemo(
    () => kMeansEuclidean2D(activeCoords, k),
    [activeCoords, k]
  );

  const quadrants2d = useMemo(
    () => assignQuadrants2D(activeCoords),
    [activeCoords]
  );

  // Assign color + legend key for every point
  const pointMeta = useMemo(() => {
    const selectedGroup = initialData.tagGroups.find(
      (g) => g.id === selectedTagGroupId
    );
    const groupTagIds = new Set(selectedGroup?.tags.map((t) => t.id) ?? []);

    return points.map((p, idx) => {
      if (colorMode === "clusters768") {
        const c = p.cluster768;
        return {
          color: CLUSTER_PALETTE[c % CLUSTER_PALETTE.length],
          groupKey: `c768:${c}`,
          groupLabel: t("clusterLabel", { index: c + 1 }),
        };
      }
      if (colorMode === "clusters2d") {
        const c = clusters2d[idx] ?? 0;
        return {
          color: CLUSTER_PALETTE[c % CLUSTER_PALETTE.length],
          groupKey: `c2d:${c}`,
          groupLabel: t("clusterLabel", { index: c + 1 }),
        };
      }
      if (colorMode === "quadrants") {
        const q = quadrants2d[idx] ?? 0;
        const qLabels = [
          t("quadrantTR"),
          t("quadrantTL"),
          t("quadrantBL"),
          t("quadrantBR"),
        ];
        return {
          color: CLUSTER_PALETTE[q % CLUSTER_PALETTE.length],
          groupKey: `q:${q}`,
          groupLabel: qLabels[q] ?? qLabels[0],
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
      // usage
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
    clusters2d,
    quadrants2d,
    selectedTagGroupId,
    initialData.tagGroups,
    tagById,
    maxUsage,
    t,
  ]);

  const legendItems = useMemo(() => {
    const counts = new Map<string, { key: string; label: string; color: string; count: number }>();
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

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchingIds = useMemo(() => {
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
  }, [points, normalizedSearch]);

  const selectedSong = useMemo(
    () => points.find((p) => p.id === selectedSongId) ?? null,
    [points, selectedSongId]
  );

  const hoveredSong = useMemo(() => {
    const idx = points.findIndex((p) => p.id === hoveredSongId);
    if (idx === -1) return null;
    return { point: points[idx], meta: pointMeta[idx], coord: activeCoords[idx] };
  }, [points, pointMeta, activeCoords, hoveredSongId]);

  useEffect(() => {
    if (selectedSongId === null) {
      setNeighbors([]);
      return;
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
  }, [selectedSongId]);

  const handleChangeK = async (nextK: number) => {
    setK(nextK);
    setActiveLegendKey(null);
    if (colorMode !== "clusters768") return;

    setIsUpdatingK(true);
    try {
      const res = await fetch(`/api/admin/songs/map?k=${nextK}`);
      if (!res.ok) throw new Error("Failed");
      const data: AdminSongsMapResponse = await res.json();
      setPoints(data.points);
    } catch {
      toast.error(t("clusterError"));
    } finally {
      setIsUpdatingK(false);
    }
  };

  const runProjection = async (params: {
    xPos: string;
    xNeg?: string | null;
    yPos: string;
    yNeg?: string | null;
  }) => {
    if (isProjecting) return;
    if (params.xPos.trim().length < 2 || params.yPos.trim().length < 2) {
      toast.error(t("axesRequired"));
      return;
    }

    setIsProjecting(true);
    try {
      const res = await fetch("/api/admin/songs/map/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          xPos: params.xPos.trim(),
          xNeg: params.xNeg?.trim() || null,
          yPos: params.yPos.trim(),
          yNeg: params.yNeg?.trim() || null,
        }),
      });
      if (!res.ok) {
        if (res.status === 429) {
          toast.error(t("rateLimitError"));
        } else {
          toast.error(t("projectError"));
        }
        return;
      }
      const data: {
        coordinates: Record<number, Point2D>;
        axes: { xPos: string; xNeg: string | null; yPos: string; yNeg: string | null };
      } = await res.json();
      setProjectedCoords(data.coordinates);
      setActiveAxesLabels(data.axes);
      setProjectionMode("axes");
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } catch {
      toast.error(t("projectError"));
    } finally {
      setIsProjecting(false);
    }
  };

  const handleAxesSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runProjection({
      xPos,
      xNeg: showXNeg ? xNeg : null,
      yPos,
      yNeg: showYNeg ? yNeg : null,
    });
  };

  const handleApplyPreset = (preset: AxisPreset) => {
    setXPos(preset.xPos);
    setXNeg(preset.xNeg ?? "");
    setShowXNeg(Boolean(preset.xNeg));
    setYPos(preset.yPos);
    setYNeg(preset.yNeg ?? "");
    setShowYNeg(Boolean(preset.yNeg));
    void runProjection({
      xPos: preset.xPos,
      xNeg: preset.xNeg ?? null,
      yPos: preset.yPos,
      yNeg: preset.yNeg ?? null,
    });
  };

  // Convert normalized [-1, 1] to SVG coords (Y inverted so +1 is top)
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
    setIsPanning(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!isPanning || !dragStartRef.current || !svgRef.current) return;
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
    setIsPanning(false);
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
    <div className="space-y-5 pb-12">
      {/* Header summary + mode controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => {
                setProjectionMode("umap");
                if (colorMode === "quadrants") setColorMode("clusters768");
              }}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                projectionMode === "umap"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t("modeNatural")}
            </button>
            <button
              type="button"
              onClick={() => setProjectionMode("axes")}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                projectionMode === "axes"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t("modeFreeAxes")}
            </button>
          </div>

          <Text variant="caption" size="xs" as="span">
            {t("indexedCount", {
              indexed: initialData.indexedSongs,
              total: initialData.totalSongs,
            })}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              <option value="clusters2d">{t("colorClusters2d")}</option>
              {projectionMode === "axes" && (
                <option value="quadrants">{t("colorQuadrants")}</option>
              )}
              {initialData.tagGroups.length > 0 && (
                <option value="tagGroup">{t("colorTagGroup")}</option>
              )}
              <option value="usage">{t("colorUsage")}</option>
            </select>
          </label>

          {(colorMode === "clusters768" || colorMode === "clusters2d") && (
            <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>{t("clustersCount")}</span>
              <select
                value={k}
                disabled={isUpdatingK}
                onChange={(e) => void handleChangeK(parseInt(e.target.value, 10))}
                className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground"
              >
                {K_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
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

          <div className="relative w-full sm:w-52">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("highlightPlaceholder")}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Free Axes panel */}
      {projectionMode === "axes" && (
        <section className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("presetsLabel")}
            </span>
            {AXIS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isProjecting || !initialData.configured}
                onClick={() => handleApplyPreset(preset)}
                className="rounded-full border border-border bg-surface-subtle px-3 py-1 text-xs text-foreground hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50"
              >
                {t(preset.labelKey)}
              </button>
            ))}
          </div>

          <form onSubmit={handleAxesSubmit} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {/* X Axis */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    {t("axisX")}
                  </span>
                  {!showXNeg ? (
                    <button
                      type="button"
                      onClick={() => setShowXNeg(true)}
                      className="inline-flex items-center gap-1 text-[11px] text-secondary hover:underline cursor-pointer"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      {t("addOppositePole")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowXNeg(false);
                        setXNeg("");
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      {t("removeOppositePole")}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {showXNeg && (
                    <>
                      <Input
                        value={xNeg}
                        onChange={(e) => setXNeg(e.target.value)}
                        placeholder={t("axisXNegPlaceholder")}
                        className="h-8 text-xs"
                        disabled={isProjecting}
                      />
                      <ArrowLeftRight
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </>
                  )}
                  <Input
                    value={xPos}
                    onChange={(e) => setXPos(e.target.value)}
                    placeholder={t("axisXPlaceholder")}
                    className="h-8 text-xs"
                    disabled={isProjecting}
                  />
                </div>
              </div>

              {/* Y Axis */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    {t("axisY")}
                  </span>
                  {!showYNeg ? (
                    <button
                      type="button"
                      onClick={() => setShowYNeg(true)}
                      className="inline-flex items-center gap-1 text-[11px] text-secondary hover:underline cursor-pointer"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      {t("addOppositePole")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowYNeg(false);
                        setYNeg("");
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      {t("removeOppositePole")}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {showYNeg && (
                    <>
                      <Input
                        value={yNeg}
                        onChange={(e) => setYNeg(e.target.value)}
                        placeholder={t("axisYNegPlaceholder")}
                        className="h-8 text-xs"
                        disabled={isProjecting}
                      />
                      <ArrowLeftRight
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </>
                  )}
                  <Input
                    value={yPos}
                    onChange={(e) => setYPos(e.target.value)}
                    placeholder={t("axisYPlaceholder")}
                    className="h-8 text-xs"
                    disabled={isProjecting}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={isProjecting || !initialData.configured}
              >
                {isProjecting ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                )}
                {t("projectButton")}
              </Button>

              {projectedCoords && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setColorMode("clusters2d");
                    setActiveLegendKey(null);
                  }}
                >
                  <Layers className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {t("reclusterOnAxes")}
                </Button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Map + Details Grid */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            {/* Zoom controls */}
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
                isPanning ? "cursor-grabbing" : "cursor-grab"
              )}
              role="img"
              aria-label={t("title")}
            >
              <g
                transform={`translate(${SVG_W / 2 + pan.x}, ${SVG_H / 2 + pan.y}) scale(${zoom}) translate(${-SVG_W / 2}, ${-SVG_H / 2})`}
              >
                {/* Crosshair guides in Free Axes mode */}
                {projectionMode === "axes" && activeAxesLabels && (
                  <g className="stroke-border" strokeWidth={1 / zoom}>
                    <line
                      x1={PAD_X}
                      y1={SVG_H / 2}
                      x2={SVG_W - PAD_X}
                      y2={SVG_H / 2}
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={SVG_W / 2}
                      y1={PAD_Y}
                      x2={SVG_W / 2}
                      y2={SVG_H - PAD_Y}
                      strokeDasharray="4 4"
                    />
                  </g>
                )}

                {/* Song dots */}
                {points.map((song, idx) => {
                  const { sx, sy } = toSvg(activeCoords[idx]);
                  const meta = pointMeta[idx];
                  const isSelected = song.id === selectedSongId;
                  const isHovered = song.id === hoveredSongId;
                  const matchesLegend =
                    !activeLegendKey || meta.groupKey === activeLegendKey;
                  const matchesSearch = !matchingIds || matchingIds.has(song.id);
                  const dimmed = !matchesLegend || !matchesSearch;
                  const baseR =
                    isSelected ? 7.5 : isHovered ? 6.5 : matchingIds?.has(song.id) ? 6 : 4.5;

                  return (
                    <g
                      key={song.id}
                      transform={`translate(${sx}, ${sy})`}
                      style={{
                        transition: isPanning
                          ? undefined
                          : "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                    >
                      <circle
                        data-song-point="true"
                        r={baseR / Math.sqrt(zoom)}
                        fill={meta.color}
                        fillOpacity={dimmed ? 0.14 : isSelected || isHovered ? 1 : 0.85}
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
                        }}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Axis pole labels pinned to SVG edges */}
              {projectionMode === "axes" && activeAxesLabels && (
                <g className="fill-muted-foreground text-[11px] font-medium pointer-events-none">
                  <text x={SVG_W - 12} y={SVG_H / 2 - 8} textAnchor="end">
                    {activeAxesLabels.xPos} →
                  </text>
                  {activeAxesLabels.xNeg && (
                    <text x={12} y={SVG_H / 2 - 8} textAnchor="start">
                      ← {activeAxesLabels.xNeg}
                    </text>
                  )}
                  <text x={SVG_W / 2} y={20} textAnchor="middle">
                    ↑ {activeAxesLabels.yPos}
                  </text>
                  {activeAxesLabels.yNeg && (
                    <text x={SVG_W / 2} y={SVG_H - 12} textAnchor="middle">
                      ↓ {activeAxesLabels.yNeg}
                    </text>
                  )}
                </g>
              )}
            </svg>

            {/* Hover floating caption */}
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
                    </span>
                  );
                })}
                {selectedSong.tagIds.length === 0 && (
                  <Text variant="caption" size="xs" as="span">
                    {t("untagged")}
                  </Text>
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
