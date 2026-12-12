import { GET } from "@/app/api/songs/semantic-search/route";
import {
  SEMANTIC_RATE_LIMIT_MAX,
  SONG_EMBEDDING_MODEL,
  clearSemanticSearchRateLimits,
  clearSongEmbeddingsCache,
  semanticSearchSongs,
} from "@/lib/song-embeddings";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetLiveUserAuth } = vi.hoisted(() => ({
  mockGetLiveUserAuth: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => ({
  getLiveUserAuth: mockGetLiveUserAuth,
}));

describe("Semantic song search integration", () => {
  const slugs = ["sem-test-consolo", "sem-test-alegria"];

  beforeEach(async () => {
    mockGetLiveUserAuth.mockReset();
    clearSemanticSearchRateLimits();
    clearSongEmbeddingsCache();
    await prisma.song.deleteMany({ where: { slug: { in: slugs } } });

    const s1 = await prisma.song.create({
      data: {
        title: "Deus Enxuga Lágrimas",
        slug: slugs[0],
        artist: "Autor A",
        lyrics: "Em meio à dor Tu me consolas",
      },
    });
    const s2 = await prisma.song.create({
      data: {
        title: "Festa de Alegria",
        slug: slugs[1],
        artist: "Autor B",
        lyrics: "Cantemos com júbilo ao Senhor",
      },
    });

    await prisma.songEmbedding.createMany({
      data: [
        {
          songId: s1.id,
          model: SONG_EMBEDDING_MODEL,
          contentHash: "hash-1",
          embedding: [0.95, 0.05, 0],
        },
        {
          songId: s2.id,
          model: SONG_EMBEDDING_MODEL,
          contentHash: "hash-2",
          embedding: [0.1, 0.99, 0],
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.song.deleteMany({ where: { slug: { in: slugs } } });
  });

  it("returns 401 for unauthenticated requests to /api/songs/semantic-search", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: false,
      userId: null,
      roles: [],
      realRoles: [],
      isPreviewing: false,
    });

    const req = new NextRequest(
      "http://localhost:3000/api/songs/semantic-search?query=consolo+no+luto"
    );
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("returns empty array when query is shorter than 4 characters", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u1",
      roles: ["WORSHIP"],
      realRoles: ["WORSHIP"],
      isPreviewing: false,
    });

    const req = new NextRequest(
      "http://localhost:3000/api/songs/semantic-search?query=abc"
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.songs).toEqual([]);
  });

  it("ranks songs by cosine similarity and respects excludedSongSlugs", async () => {
    const result = await semanticSearchSongs("consolo no luto", {
      queryEmbeddingOverride: [1, 0, 0],
      minScore: 0.5,
    });

    expect(result.songs.map((s) => s.slug)).toEqual([slugs[0]]);

    const excluded = await semanticSearchSongs("consolo no luto", {
      queryEmbeddingOverride: [1, 0, 0],
      excludedSongSlugs: [slugs[0]],
      minScore: 0.5,
    });
    expect(excluded.songs).toEqual([]);
  });

  it("returns 429 when an authenticated user exceeds the per-minute rate limit", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    try {
      mockGetLiveUserAuth.mockResolvedValue({
        authenticated: true,
        userId: "rate-limit-user",
        roles: ["WORSHIP"],
        realRoles: ["WORSHIP"],
        isPreviewing: false,
      });

      for (let i = 0; i < SEMANTIC_RATE_LIMIT_MAX; i++) {
        const req = new NextRequest(
          `http://localhost:3000/api/songs/semantic-search?query=tema+teste+${i}`
        );
        const res = await GET(req);
        expect(res.status).toBe(200);
      }

      const blockedReq = new NextRequest(
        "http://localhost:3000/api/songs/semantic-search?query=tema+bloqueado"
      );
      const blockedRes = await GET(blockedReq);
      expect(blockedRes.status).toBe(429);
      const data = await blockedRes.json();
      expect(data.rateLimited).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
