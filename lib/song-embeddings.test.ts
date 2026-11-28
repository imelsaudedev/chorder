import {
  buildSongEmbeddingText,
  computeContentHash,
  cosineSimilarity,
} from "./song-embeddings";
import { describe, expect, it } from "vitest";

describe("song-embeddings helpers", () => {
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
});
