import {
  SONG_EMBEDDING_MODEL,
  cosineSimilarity,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import {
  type Point2D,
  createSeededRandom,
  kMeansCosine,
  normalizePoints2D,
  projectOntoSemanticAxes,
} from "@/lib/song-map-math";
import prisma from "@/prisma/client";
import { createHash } from "crypto";
import { UMAP } from "umap-js";

export type { Point2D };
export {
  assignQuadrants2D,
  createSeededRandom,
  kMeansCosine,
  kMeansEuclidean2D,
  normalizePoints2D,
  projectOntoSemanticAxes,
} from "@/lib/song-map-math";

export type MapSongPoint = {
  id: number;
  slug: string;
  title: string;
  artist: string | null;
  umapX: number;
  umapY: number;
  cluster768: number;
  tagIds: number[];
  usageCount: number;
  lastUsedAt: string | null;
};

export type MapTagGroup = {
  id: number;
  name: string;
  color: string;
  tags: Array<{
    id: number;
    name: string;
    color: string | null;
  }>;
};

export type AdminSongsMapResponse = {
  points: MapSongPoint[];
  tagGroups: MapTagGroup[];
  totalSongs: number;
  indexedSongs: number;
  k: number;
  configured: boolean;
};

/** Computes a deterministic 2D UMAP layout for the given embeddings. */
export function computeUmap2D(embeddings: readonly (readonly number[])[]): Point2D[] {
  const n = embeddings.length;
  if (n === 0) return [];
  if (n === 1) return [{ x: 0, y: 0 }];
  if (n <= 4) {
    return embeddings.map((_, i) => {
      const angle = (2 * Math.PI * i) / n;
      return { x: Math.cos(angle), y: Math.sin(angle) };
    });
  }

  const nNeighbors = Math.min(15, Math.max(3, Math.floor(n / 3)));
  const umap = new UMAP({
    nComponents: 2,
    nNeighbors,
    minDist: 0.15,
    random: createSeededRandom(42),
  });

  const raw = umap.fit(embeddings.map((e) => Array.from(e)));
  return normalizePoints2D(raw.map(([x, y]) => ({ x, y })));
}

let cachedUmap: {
  signature: string;
  coordsBySongId: Map<number, Point2D>;
} | null = null;

function buildDatasetSignature(
  rows: Array<{ songId: number; contentHash: string }>
): string {
  const hash = createHash("sha256");
  for (const row of rows) {
    hash.update(`${row.songId}:${row.contentHash};`);
  }
  return hash.digest("hex");
}

export function clearUmapCache(): void {
  cachedUmap = null;
}

export async function getAdminSongsMapData(
  requestedK = 6
): Promise<AdminSongsMapResponse> {
  const k = Math.max(2, Math.min(12, Math.round(requestedK)));

  const [totalSongs, rows, tagGroups, usages] = await Promise.all([
    prisma.song.count({ where: { isDeleted: false } }),
    prisma.songEmbedding.findMany({
      where: {
        model: SONG_EMBEDDING_MODEL,
        song: { isDeleted: false },
      },
      orderBy: { songId: "asc" },
      select: {
        songId: true,
        contentHash: true,
        embedding: true,
        song: {
          select: {
            id: true,
            slug: true,
            title: true,
            artist: true,
            tags: { select: { id: true } },
          },
        },
      },
    }),
    prisma.tagGroup.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        color: true,
        tags: {
          orderBy: [{ order: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true },
        },
      },
    }),
    prisma.serviceUnit.findMany({
      where: {
        arrangement: { isNot: null },
        service: { isDeleted: false, status: "PUBLISHED", scope: "CHURCH" },
      },
      select: {
        arrangement: { select: { songId: true } },
        service: { select: { id: true, date: true } },
      },
    }),
  ]);

  const usageMap = new Map<number, { count: number; lastUsedAt: string | null }>();
  const seenServicesBySong = new Map<number, Set<number>>();
  for (const u of usages) {
    const sId = u.arrangement?.songId;
    if (!sId) continue;
    let seen = seenServicesBySong.get(sId);
    if (!seen) {
      seen = new Set();
      seenServicesBySong.set(sId, seen);
    }
    if (seen.has(u.service.id)) continue;
    seen.add(u.service.id);

    const prev = usageMap.get(sId) ?? { count: 0, lastUsedAt: null };
    const dateIso = u.service.date.toISOString();
    usageMap.set(sId, {
      count: prev.count + 1,
      lastUsedAt:
        !prev.lastUsedAt || dateIso > prev.lastUsedAt
          ? dateIso
          : prev.lastUsedAt,
    });
  }

  const embeddings = rows.map((r) => r.embedding);
  const signature = buildDatasetSignature(rows);

  let coordsBySongId: Map<number, Point2D>;
  if (cachedUmap && cachedUmap.signature === signature) {
    coordsBySongId = cachedUmap.coordsBySongId;
  } else {
    const umapCoords = computeUmap2D(embeddings);
    coordsBySongId = new Map<number, Point2D>();
    for (let i = 0; i < rows.length; i++) {
      coordsBySongId.set(rows[i].songId, umapCoords[i]);
    }
    cachedUmap = { signature, coordsBySongId };
  }

  const clusters = kMeansCosine(embeddings, k);

  const points: MapSongPoint[] = rows.map((row, idx) => {
    const coord = coordsBySongId.get(row.songId) ?? { x: 0, y: 0 };
    const stats = usageMap.get(row.songId);
    return {
      id: row.song.id,
      slug: row.song.slug,
      title: row.song.title,
      artist: row.song.artist,
      umapX: coord.x,
      umapY: coord.y,
      cluster768: clusters[idx] ?? 0,
      tagIds: row.song.tags.map((t) => t.id),
      usageCount: stats?.count ?? 0,
      lastUsedAt: stats?.lastUsedAt ?? null,
    };
  });

  return {
    points,
    tagGroups,
    totalSongs,
    indexedSongs: rows.length,
    k,
    configured: isSemanticSearchConfigured(),
  };
}

export async function projectAllSongsOntoAxes(axes: {
  xPos: readonly number[];
  xNeg?: readonly number[] | null;
  yPos: readonly number[];
  yNeg?: readonly number[] | null;
}): Promise<Record<number, Point2D>> {
  const rows = await prisma.songEmbedding.findMany({
    where: {
      model: SONG_EMBEDDING_MODEL,
      song: { isDeleted: false },
    },
    orderBy: { songId: "asc" },
    select: { songId: true, embedding: true },
  });

  const projected = projectOntoSemanticAxes(
    rows.map((r) => r.embedding),
    axes
  );

  const coordinates: Record<number, Point2D> = {};
  for (let i = 0; i < rows.length; i++) {
    coordinates[rows[i].songId] = projected[i];
  }
  return coordinates;
}

export async function getNearestSongNeighbors(
  songId: number,
  limit = 5
): Promise<
  Array<{
    id: number;
    slug: string;
    title: string;
    artist: string | null;
    score: number;
  }>
> {
  const target = await prisma.songEmbedding.findUnique({
    where: { songId },
    select: { model: true, embedding: true },
  });
  if (!target || target.model !== SONG_EMBEDDING_MODEL) return [];

  const others = await prisma.songEmbedding.findMany({
    where: {
      model: SONG_EMBEDDING_MODEL,
      songId: { not: songId },
      song: { isDeleted: false },
    },
    select: {
      songId: true,
      embedding: true,
      song: { select: { id: true, slug: true, title: true, artist: true } },
    },
  });

  return others
    .map((row) => ({
      id: row.song.id,
      slug: row.song.slug,
      title: row.song.title,
      artist: row.song.artist,
      score: cosineSimilarity(target.embedding, row.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
