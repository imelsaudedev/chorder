import {
  buildSongEmbeddingText,
  checkSemanticSearchRateLimit,
  clearQueryEmbeddingCache,
  clearSemanticSearchRateLimits,
  computeContentHash,
  cosineSimilarity,
  getCachedQueryEmbedding,
} from "./song-embeddings";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("song-embeddings helpers", () => {
  beforeEach(() => {
    clearQueryEmbeddingCache();
    clearSemanticSearchRateLimits();
  });

  it("builds structured embedding text with title, artist, tags, and cleaned lyrics", () => {
    const text = buildSongEmbeddingText({
      title: "  Bondade de Deus  ",
      artist: "  Isaías Saad ",
      tags: [{ name: "Adoração" }, { name: "Graça" }],
      lyrics: "Te amo Deus\r\n\r\n\r\nTua graça nunca falha\n",
    });

    expect(text).toBe(
      "Título: Bondade de Deus\nCompositor: Isaías Saad\nCategorias: Adoração, Graça\n\nTe amo Deus\n\nTua graça nunca falha"
    );
  });

  it("computes deterministic content hashes", () => {
    const h1 = computeContentHash("abc");
    const h2 = computeContentHash("abc");
    const h3 = computeContentHash("abd");

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });

  it("computes cosine similarity accurately", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 0, 0], [-1, 0, 0])).toBeCloseTo(-1, 5);
    expect(cosineSimilarity([1, 2], [2, 4])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 0], [1, 0, 0])).toBe(0);
  });

  it("caches normalized query embeddings so repeated searches only call embedFn once", async () => {
    const embedFn = vi.fn().mockResolvedValue([0.1, 0.2, 0.3]);

    const first = await getCachedQueryEmbedding("  Consolo   no Luto ", embedFn);
    const second = await getCachedQueryEmbedding("consolo no luto", embedFn);

    expect(first).toEqual([0.1, 0.2, 0.3]);
    expect(second).toEqual([0.1, 0.2, 0.3]);
    expect(embedFn).toHaveBeenCalledTimes(1);
    expect(embedFn).toHaveBeenCalledWith("consolo no luto", "RETRIEVAL_QUERY");
  });

  it("enforces per-user sliding-window rate limit and resets after window expires", () => {
    const t0 = 1_000_000;
    expect(
      checkSemanticSearchRateLimit("user-a", { now: t0, maxRequests: 2, windowMs: 60_000 })
    ).toEqual({ allowed: true, remaining: 1 });
    expect(
      checkSemanticSearchRateLimit("user-a", { now: t0 + 1000, maxRequests: 2, windowMs: 60_000 })
    ).toEqual({ allowed: true, remaining: 0 });
    expect(
      checkSemanticSearchRateLimit("user-a", { now: t0 + 2000, maxRequests: 2, windowMs: 60_000 })
    ).toEqual({ allowed: false, remaining: 0 });

    // Other user is unaffected
    expect(
      checkSemanticSearchRateLimit("user-b", { now: t0 + 2000, maxRequests: 2, windowMs: 60_000 })
    ).toEqual({ allowed: true, remaining: 1 });

    // After window passes for both prior timestamps, user-a has fresh capacity
    expect(
      checkSemanticSearchRateLimit("user-a", { now: t0 + 61_000, maxRequests: 2, windowMs: 60_000 })
    ).toEqual({ allowed: true, remaining: 1 });
  });
});
