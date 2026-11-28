import prisma from "@/prisma/client";
import type { ClientSong } from "@/prisma/models";
import { GoogleGenAI } from "@google/genai";
import { createHash } from "crypto";

export const SONG_EMBEDDING_MODEL = "gemini-embedding-2";
export const SONG_EMBEDDING_DIMENSIONS = 768;
export const DEFAULT_SEMANTIC_MIN_SCORE = 0.52;
export const DEFAULT_SEMANTIC_LIMIT = 12;

type QueryCacheEntry = {
  embedding: number[];
  expiresAt: number;
};

const QUERY_CACHE_MAX = 200;
const QUERY_CACHE_TTL_MS = 15 * 60 * 1000;
const queryEmbeddingCache = new Map<string, QueryCacheEntry>();

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "REPLACE_BY_YOUR_GEMINI_API_KEY") {
    return null;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({ apiKey });
  }
  return cachedAiClient;
}

export function isSemanticSearchConfigured(): boolean {
  return getAiClient() !== null;
}

export function buildSongEmbeddingText(song: {
  title: string;
  artist?: string | null;
  lyrics: string;
  tags?: Array<{ name: string }>;
}): string {
  const lines: string[] = [];
  if (song.title.trim()) {
    lines.push(`Título: ${song.title.trim()}`);
  }
  if (song.artist?.trim()) {
    lines.push(`Compositor: ${song.artist.trim()}`);
  }
  const tagNames = (song.tags ?? [])
    .map((t) => t.name.trim())
    .filter(Boolean);
  if (tagNames.length > 0) {
    lines.push(`Categorias: ${tagNames.join(", ")}`);
  }
  const cleanLyrics = song.lyrics
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (cleanLyrics) {
    lines.push("");
    lines.push(cleanLyrics);
  }
  return lines.join("\n").trim();
}

export function computeContentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function generateEmbedding(
  text: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY"
): Promise<number[] | null> {
  const ai = getAiClient();
  if (!ai) return null;

  const trimmed = text.trim();
  if (!trimmed) return null;

  const response = await ai.models.embedContent({
    model: SONG_EMBEDDING_MODEL,
    contents: trimmed,
    config: {
      taskType,
      outputDimensionality: SONG_EMBEDDING_DIMENSIONS,
    },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length === 0) return null;
  return values;
}

async function getCachedQueryEmbedding(query: string): Promise<number[] | null> {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;

  const now = Date.now();
  const cached = queryEmbeddingCache.get(normalized);
  if (cached && cached.expiresAt > now) {
    // Refresh LRU order
    queryEmbeddingCache.delete(normalized);
    queryEmbeddingCache.set(normalized, cached);
    return cached.embedding;
  }
  if (cached) {
    queryEmbeddingCache.delete(normalized);
  }

  const embedding = await generateEmbedding(normalized, "RETRIEVAL_QUERY");
  if (!embedding) return null;

  if (queryEmbeddingCache.size >= QUERY_CACHE_MAX) {
    const oldestKey = queryEmbeddingCache.keys().next().value;
    if (oldestKey !== undefined) {
      queryEmbeddingCache.delete(oldestKey);
    }
  }
  queryEmbeddingCache.set(normalized, {
    embedding,
    expiresAt: now + QUERY_CACHE_TTL_MS,
  });
  return embedding;
}

export function clearQueryEmbeddingCache(): void {
  queryEmbeddingCache.clear();
}

export type SyncSongEmbeddingResult =
  | { status: "updated" }
  | { status: "unchanged" }
  | { status: "skipped_no_key" }
  | { status: "skipped_deleted" }
  | { status: "skipped_empty" };

export async function syncSongEmbedding(
  songId: number
): Promise<SyncSongEmbeddingResult> {
  if (!isSemanticSearchConfigured()) {
    return { status: "skipped_no_key" };
  }

  const song = await prisma.song.findUnique({
    where: { id: songId },
    select: {
      id: true,
      title: true,
      artist: true,
      lyrics: true,
      isDeleted: true,
      tags: { select: { name: true }, orderBy: { name: "asc" } },
      embedding: { select: { model: true, contentHash: true } },
    },
  });

  if (!song || song.isDeleted) {
    return { status: "skipped_deleted" };
  }

  const text = buildSongEmbeddingText(song);
  if (!text) {
    return { status: "skipped_empty" };
  }

  const contentHash = computeContentHash(text);
  if (
    song.embedding?.contentHash === contentHash &&
    song.embedding?.model === SONG_EMBEDDING_MODEL
  ) {
    return { status: "unchanged" };
  }

  const values = await generateEmbedding(text, "RETRIEVAL_DOCUMENT");
  if (!values) {
    return { status: "skipped_no_key" };
  }

  await prisma.songEmbedding.upsert({
    where: { songId: song.id },
    create: {
      songId: song.id,
      model: SONG_EMBEDDING_MODEL,
      contentHash,
      embedding: values,
    },
    update: {
      model: SONG_EMBEDDING_MODEL,
      contentHash,
      embedding: values,
    },
  });

  return { status: "updated" };
}

export type SemanticSearchResult = {
  songs: ClientSong[];
  unavailable?: boolean;
};

export async function semanticSearchSongs(
  query: string,
  {
    tagIds = [],
    excludedSongSlugs = [],
    limit = DEFAULT_SEMANTIC_LIMIT,
    minScore = DEFAULT_SEMANTIC_MIN_SCORE,
    withUsageStats = false,
    includeHolyricsId = false,
    queryEmbeddingOverride,
  }: {
    tagIds?: number[];
    excludedSongSlugs?: string[];
    limit?: number;
    minScore?: number;
    withUsageStats?: boolean;
    includeHolyricsId?: boolean;
    queryEmbeddingOverride?: number[];
  } = {}
): Promise<SemanticSearchResult> {
  const queryEmbedding =
    queryEmbeddingOverride ?? (await getCachedQueryEmbedding(query));

  if (!queryEmbedding) {
    return { songs: [], unavailable: true };
  }

  const tagFilter =
    tagIds.length > 0
      ? { AND: tagIds.map((id) => ({ tags: { some: { id } } })) }
      : {};

  const candidates = await prisma.songEmbedding.findMany({
    where: {
      model: SONG_EMBEDDING_MODEL,
      song: {
        isDeleted: false,
        ...(excludedSongSlugs.length > 0
          ? { slug: { notIn: excludedSongSlugs } }
          : {}),
        ...tagFilter,
      },
    },
    select: {
      songId: true,
      embedding: true,
    },
  });

  const scored = candidates
    .map((row) => ({
      songId: row.songId,
      score: cosineSimilarity(queryEmbedding, row.embedding),
    }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (scored.length === 0) {
    return { songs: [] };
  }

  const topIds = scored.map((s) => s.songId);
  const rawSongs = await prisma.song.findMany({
    where: { id: { in: topIds }, isDeleted: false },
    select: {
      id: true,
      title: true,
      slug: true,
      lyrics: true,
      artist: true,
      isDeleted: true,
      holyricsId: true,
      arrangements: {
        where: { isServiceArrangement: false, isDeleted: false },
        select: {
          id: true,
          name: true,
          key: true,
          isDefault: true,
          isDeleted: true,
          isServiceArrangement: true,
          originalArrangementId: true,
          youtubeUrl: true,
          audios: {
            select: { id: true, url: true, label: true, order: true },
            orderBy: { order: "asc" },
          },
        },
        orderBy: [{ isDefault: "desc" }],
      },
      tags: {
        orderBy: [
          { group: { order: "asc" } },
          { order: "asc" },
          { name: "asc" },
        ],
        select: {
          id: true,
          name: true,
          group: { select: { id: true, name: true, color: true } },
        },
      },
    },
  });

  // Optionally attach usage stats matching retrieveSongs behavior
  let usageMap: Map<number, { count: number; lastUsedAt: Date | null }> | null =
    null;
  if (withUsageStats && rawSongs.length > 0) {
    const usages = await prisma.serviceUnit.findMany({
      where: {
        arrangement: { songId: { in: topIds } },
        service: { isDeleted: false, status: "PUBLISHED", scope: "CHURCH" },
      },
      select: {
        arrangement: { select: { songId: true } },
        service: { select: { id: true, date: true } },
      },
    });
    usageMap = new Map();
    const seenPerSong = new Map<number, Set<number>>();
    for (const u of usages) {
      const sId = u.arrangement?.songId;
      if (!sId) continue;
      let seen = seenPerSong.get(sId);
      if (!seen) {
        seen = new Set();
        seenPerSong.set(sId, seen);
      }
      if (seen.has(u.service.id)) continue;
      seen.add(u.service.id);

      const prev = usageMap.get(sId) ?? { count: 0, lastUsedAt: null };
      const serviceDate = u.service.date;
      usageMap.set(sId, {
        count: prev.count + 1,
        lastUsedAt:
          !prev.lastUsedAt || serviceDate > prev.lastUsedAt
            ? serviceDate
            : prev.lastUsedAt,
      });
    }
  }

  const songById = new Map(rawSongs.map((s) => [s.id, s]));
  const orderedSongs: ClientSong[] = [];

  for (const id of topIds) {
    const s = songById.get(id);
    if (!s) continue;
    const lyricsPreview = s.lyrics
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .slice(0, 4)
      .join("\n");
    const stats = usageMap?.get(s.id);
    orderedSongs.push({
      ...s,
      lyrics: lyricsPreview,
      holyricsId: includeHolyricsId ? s.holyricsId : null,
      ...(withUsageStats
        ? {
            usageCount: stats?.count ?? 0,
            lastUsedAt: stats?.lastUsedAt ?? null,
          }
        : {}),
    });
  }

  return { songs: orderedSongs };
}
