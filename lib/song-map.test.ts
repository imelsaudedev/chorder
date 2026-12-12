import {
  assignQuadrants2D,
  decodeEmbeddingsInt8Base64,
  encodeEmbeddingsInt8Base64,
  findNearestNeighborsLocal,
  getClusterColor,
  kMeansCosine,
  kMeansEuclidean2D,
  normalizePoints2D,
  normalizePoints3D,
  project3DTo2D,
  projectOntoSemanticAxes,
} from "./song-map-math";
import { describe, expect, it } from "vitest";

describe("song-map math helpers", () => {
  it("normalizes 2D points into [-1, 1]", () => {
    const res = normalizePoints2D([
      { x: 10, y: -5 },
      { x: 20, y: 0 },
      { x: 30, y: 5 },
    ]);
    expect(res[0]).toEqual({ x: -1, y: -1 });
    expect(res[1]).toEqual({ x: 0, y: 0 });
    expect(res[2]).toEqual({ x: 1, y: 1 });
  });

  it("projects embeddings onto bipolar and single-term semantic axes", () => {
    const embeddings = [
      [1, 0, 0], // aligned with xPos
      [0, 1, 0], // aligned with xNeg
      [0, 0, 1], // aligned with yPos
    ];

    const projected = projectOntoSemanticAxes(embeddings, {
      xPos: [1, 0, 0],
      xNeg: [0, 1, 0],
      yPos: [0, 0, 1],
      yNeg: null,
    });

    // Song 0 has highest X, Song 1 has lowest X, Song 2 has highest Y
    expect(projected[0].x).toBeCloseTo(1, 5);
    expect(projected[1].x).toBeCloseTo(-1, 5);
    expect(projected[2].y).toBeCloseTo(1, 5);
  });

  it("separates distinct vectors into deterministic cosine K-Means clusters", () => {
    const embeddings = [
      [1, 0, 0],
      [0.98, 0.02, 0],
      [0, 1, 0],
      [0.02, 0.98, 0],
    ];
    const run1 = kMeansCosine(embeddings, 2);
    const run2 = kMeansCosine(embeddings, 2);

    expect(run1).toEqual(run2);
    expect(run1[0]).toBe(run1[1]);
    expect(run1[2]).toBe(run1[3]);
    expect(run1[0]).not.toBe(run1[2]);
  });

  it("separates 2D points into deterministic Euclidean K-Means clusters and quadrants", () => {
    const pts = [
      { x: 0.9, y: 0.9 },
      { x: 0.8, y: 0.85 },
      { x: -0.9, y: -0.9 },
      { x: -0.8, y: -0.85 },
    ];
    const clusters = kMeansEuclidean2D(pts, 2);
    expect(clusters[0]).toBe(clusters[1]);
    expect(clusters[2]).toBe(clusters[3]);
    expect(clusters[0]).not.toBe(clusters[2]);

    const quads = assignQuadrants2D([
      { x: 1, y: 1 },
      { x: -1, y: 1 },
      { x: -1, y: -1 },
      { x: 1, y: -1 },
    ]);
    expect(quads).toEqual([0, 1, 2, 3]);
  });

  it("isotropically normalizes 3D points, projects 3D->2D with depth, and generates colors beyond 12 clusters", () => {
    const norm3 = normalizePoints3D([
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 20, z: 30 },
    ]);
    // Max span is 30 on Z -> halfMaxSpan = 15, preserving 1:2:3 aspect ratio
    expect(norm3[0].z).toBeCloseTo(-1, 5);
    expect(norm3[1].z).toBeCloseTo(1, 5);
    expect(norm3[1].x).toBeCloseTo(1 / 3, 5);
    expect(norm3[1].y).toBeCloseTo(2 / 3, 5);

    const front = project3DTo2D({ x: 0, y: 0, z: 1 }, 0, 0);
    const back = project3DTo2D({ x: 0, y: 0, z: -1 }, 0, 0);
    expect(front.depth).toBeGreaterThan(back.depth);

    const c20 = getClusterColor(20);
    const c21 = getClusterColor(21);
    expect(c20).toMatch(/^hsl\(/);
    expect(c20).not.toBe(c21);
  });

  it("round-trips Int8 quantized embeddings and finds local nearest neighbors", () => {
    const raw = [
      [1, 0, 0],
      [0.95, 0.05, 0],
      [0, 1, 0],
    ];
    const { base64, dims } = encodeEmbeddingsInt8Base64(raw);
    expect(dims).toBe(3);

    const decoded = decodeEmbeddingsInt8Base64(base64, raw.length, dims);
    expect(decoded).toHaveLength(3);
    expect(decoded[0][0]).toBeCloseTo(1, 2);

    const neighbors = findNearestNeighborsLocal(decoded, 0, 2);
    expect(neighbors[0].index).toBe(1);
    expect(neighbors[0].score).toBeGreaterThan(0.95);
  });
});
