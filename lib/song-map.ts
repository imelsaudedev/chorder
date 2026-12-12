import {
  SONG_EMBEDDING_MODEL,
  cosineSimilarity,
  getCachedActiveSongEmbeddings,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import {
  type Point2D,
  type Point3D,
  createSeededRandom,
  encodeEmbeddingsInt8Base64,
  kMeansCosine,
  normalizePoints2D,
  normalizePoints3D,
  projectOntoSemanticAxes,
} from "@/lib/song-map-math";
import prisma from "@/prisma/client";
import { createHash } from "crypto";
import { UMAP } from "umap-js";

export type { Point2D, Point3D };
export type UmapGranularity = "local" | "balanced" | "global";

export {
  assignQuadrants2D,
  createSeededRandom,
  getClusterColor,
  kMeansCosine,
  kMeansEuclidean2D,
  normalizePoints2D,
  normalizePoints3D,
  project3DTo2D,
  projectOntoSemanticAxes,
} from "@/lib/song-map-math";

export type MapSongPoint = {
  id: number;
  slug: string;
  title: string;
  artist: string | null;
  umapX: number;
  umapY: number;
  umapZ: number;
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
  embeddingsInt8Base64: string;
  embeddingDims: number;
  tagGroups: MapTagGroup[];
  totalSongs: number;
  indexedSongs: number;
  k: number;
  dims: 2 | 3;
  granularity: UmapGranularity;
  configured: boolean;
};

function cosineDistance(a: number[], b: number[]): number {
  return Math.max(0, 1 - cosineSimilarity(a, b));
}

function umapParamsFor(
  n: number,
  granularity: UmapGranularity,
  dims: 2 | 3
): { nNeighbors: number; minDist: number } {
  if (granularity === "local") {
    return {
      nNeighbors: Math.min(6, Math.max(3, Math.floor(n / 4))),
      minDist: dims === 3 ? 0.02 : 0.06,
    };
  }
  if (granularity === "global") {
    return {
      nNeighbors: Math.min(35, Math.max(5, Math.floor(n / 2))),
      minDist: dims === 3 ? 0.08 : 0.2,
    };
  }
  return {
    nNeighbors: Math.min(15, Math.max(3, Math.floor(n / 3))),
    minDist: dims === 3 ? 0.04 : 0.12,
  };
}

/** Computes a deterministic 2D UMAP layout using cosine distance. */
export function computeUmap2D(
  embeddings: readonly (readonly number[])[],
  granularity: UmapGranularity = "balanced"
): Point2D[] {
  const n = embeddings.length;
  if (n === 0) return [];
  if (n === 1) return [{ x: 0, y: 0 }];
  if (n <= 4) {
    return embeddings.map((_, i) => {
      const angle = (2 * Math.PI * i) / n;
      return { x: Math.cos(angle), y: Math.sin(angle) };
    });
  }

  const { nNeighbors, minDist } = umapParamsFor(n, granularity, 2);
  const umap = new UMAP({
    nComponents: 2,
    nNeighbors,
    minDist,
    distanceFn: cosineDistance,
    random: createSeededRandom(42),
  });

  const raw = umap.fit(embeddings.map((e) => Array.from(e)));
  return normalizePoints2D(raw.map(([x, y]) => ({ x, y })));
}

/** Computes a deterministic 3D UMAP layout using cosine distance and isotropic normalization. */
export function computeUmap3D(
  embeddings: readonly (readonly number[])[],
  granularity: UmapGranularity = "balanced"
): Point3D[] {
  const n = embeddings.length;
  if (n === 0) return [];
  if (n === 1) return [{ x: 0, y: 0, z: 0 }];
  if (n <= 4) {
    return embeddings.map((_, i) => {
      const angle = (2 * Math.PI * i) / n;
      return { x: Math.cos(angle), y: Math.sin(angle), z: (i - n / 2) / n };
    });
  }

  const { nNeighbors, minDist } = umapParamsFor(n, granularity, 3);
  const umap = new UMAP({
    nComponents: 3,
    nNeighbors,
    minDist,
    distanceFn: cosineDistance,
    random: createSeededRandom(42),
  });

  const raw = umap.fit(embeddings.map((e) => Array.from(e)));
  return normalizePoints3D(raw.map(([x, y, z]) => ({ x, y, z })));
}

const umapCache = new Map<string, Map<number, Point3D>>();
const UMAP_CACHE_MAX = 12;

function buildDatasetSignature(
  rows: Array<{ songId: number; contentHash: string }>,
  dims: 2 | 3,
  granularity: UmapGranularity
): string {
  const hash = createHash("sha256");
  hash.update(`dims=${dims};gran=${granularity};`);
  for (const row of rows) {
    hash.update(`${row.songId}:${row.contentHash};`);
  }
  return hash.digest("hex");
}

export function clearUmapCache(): void {
  umapCache.clear();
}

export async function getAdminSongsMapData(
  requestedK = 6,
  {
    dims = 2,
    granularity = "balanced",
  }: { dims?: 2 | 3; granularity?: UmapGranularity } = {}
): Promise<AdminSongsMapResponse> {
  const k = Math.max(2, Math.min(30, Math.round(requestedK)));

  const [totalSongs, cachedEmbRows, songMetaRows, tagGroups, usages] =
    await Promise.all([
      prisma.song.count({ where: { isDeleted: false } }),
      getCachedActiveSongEmbeddings(),
      prisma.song.findMany({
        where: { isDeleted: false },
        select: {
          id: true,
          slug: true,
          title: true,
          artist: true,
          tags: { select: { id: true } },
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

  const songMetaById = new Map(songMetaRows.map((s) => [s.id, s]));
  const rows = cachedEmbRows
    .map((emb) => {
      const song = songMetaById.get(emb.songId);
      if (!song) return null;
      return { ...emb, song };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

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
  const signature = buildDatasetSignature(rows, dims, granularity);

  let coordsBySongId = umapCache.get(signature);
  if (!coordsBySongId) {
    coordsBySongId = new Map<number, Point3D>();
    if (dims === 3) {
      const coords = computeUmap3D(embeddings, granularity);
      for (let i = 0; i < rows.length; i++) {
        coordsBySongId.set(rows[i].songId, coords[i]);
      }
    } else {
      const coords = computeUmap2D(embeddings, granularity);
      for (let i = 0; i < rows.length; i++) {
        coordsBySongId.set(rows[i].songId, {
          x: coords[i].x,
          y: coords[i].y,
          z: 0,
        });
      }
    }
    if (umapCache.size >= UMAP_CACHE_MAX) {
      const oldestKey = umapCache.keys().next().value;
      if (oldestKey !== undefined) umapCache.delete(oldestKey);
    }
    umapCache.set(signature, coordsBySongId);
  }

  const clusters = kMeansCosine(embeddings, k);

  const points: MapSongPoint[] = rows.map((row, idx) => {
    const coord = coordsBySongId.get(row.songId) ?? { x: 0, y: 0, z: 0 };
    const stats = usageMap.get(row.songId);
    return {
      id: row.song.id,
      slug: row.song.slug,
      title: row.song.title,
      artist: row.song.artist,
      umapX: coord.x,
      umapY: coord.y,
      umapZ: coord.z,
      cluster768: clusters[idx] ?? 0,
      tagIds: row.song.tags.map((t) => t.id),
      usageCount: stats?.count ?? 0,
      lastUsedAt: stats?.lastUsedAt ?? null,
    };
  });

  const { base64: embeddingsInt8Base64, dims: embeddingDims } =
    encodeEmbeddingsInt8Base64(embeddings);

  return {
    points,
    embeddingsInt8Base64,
    embeddingDims,
    tagGroups,
    totalSongs,
    indexedSongs: rows.length,
    k,
    dims,
    granularity,
    configured: isSemanticSearchConfigured(),
  };
}

export async function projectAllSongsOntoAxes(axes: {
  xPos: readonly number[];
  xNeg?: readonly number[] | null;
  yPos: readonly number[];
  yNeg?: readonly number[] | null;
}): Promise<Record<number, Point2D>> {
  const rows = await getCachedActiveSongEmbeddings();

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
