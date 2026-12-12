export type Point2D = { x: number; y: number };
export type Point3D = { x: number; y: number; z: number };

export const CLUSTER_PALETTE = [
  "#2563eb", // blue
  "#d97706", // amber
  "#059669", // emerald
  "#db2777", // pink
  "#7c3aed", // violet
  "#0891b2", // cyan
  "#dc2626", // red
  "#65a30d", // lime
  "#ea580c", // orange
  "#4f46e5", // indigo
  "#0d9488", // teal
  "#c026d3", // fuchsia
] as const;

/** Returns a distinct color for any cluster index (supports K up to 30+). */
export function getClusterColor(index: number): string {
  if (index >= 0 && index < CLUSTER_PALETTE.length) {
    return CLUSTER_PALETTE[index];
  }
  const hue = Math.round((index * 137.508) % 360);
  return `hsl(${hue}, 68%, 46%)`;
}

/** Isotropically normalizes 3D points into [-1, 1] preserving true aspect ratio across X, Y, Z. */
export function normalizePoints3D(points: Point3D[]): Point3D[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ x: 0, y: 0, z: 0 }];

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const midZ = (minZ + maxZ) / 2;
  const halfMaxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2;

  if (halfMaxSpan <= 1e-9) {
    return points.map(() => ({ x: 0, y: 0, z: 0 }));
  }

  return points.map((p) => ({
    x: (p.x - midX) / halfMaxSpan,
    y: (p.y - midY) / halfMaxSpan,
    z: (p.z - midZ) / halfMaxSpan,
  }));
}

/** Rotates a 3D point by yaw (Y-axis) and pitch (X-axis) and applies soft perspective projection. */
export function project3DTo2D(
  p: Point3D,
  yaw: number,
  pitch: number
): { x: number; y: number; z: number; depth: number } {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;

  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = p.y * sinP + z1 * cosP;

  const cameraDist = 3.2;
  const perspective = cameraDist / Math.max(0.8, cameraDist - z2);
  // depth in [0.4, 1.3] for subtle radius & opacity cues
  const depth = Math.max(0.4, Math.min(1.3, (z2 + 1.8) / 2.2));

  return {
    x: x1 * perspective * 0.78,
    y: y2 * perspective * 0.78,
    z: z2,
    depth,
  };
}

export function cosineSimilarityPure(
  a: readonly number[],
  b: readonly number[]
): number {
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

/** Deterministic PRNG (mulberry32) so UMAP and K-Means produce stable layouts. */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normalizes 2D points into [-1, 1] independently per axis. */
export function normalizePoints2D(points: Point2D[]): Point2D[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ x: 0, y: 0 }];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;

  return points.map((p) => ({
    x: spanX > 1e-9 ? ((p.x - minX) / spanX) * 2 - 1 : 0,
    y: spanY > 1e-9 ? ((p.y - minY) / spanY) * 2 - 1 : 0,
  }));
}

/** Projects embeddings onto 2 semantic axes (single-term or bipolar pos - neg). */
export function projectOntoSemanticAxes(
  embeddings: readonly (readonly number[])[],
  axes: {
    xPos: readonly number[];
    xNeg?: readonly number[] | null;
    yPos: readonly number[];
    yNeg?: readonly number[] | null;
  }
): Point2D[] {
  const raw: Point2D[] = embeddings.map((vec) => {
    const x = axes.xNeg
      ? cosineSimilarityPure(vec, axes.xPos) - cosineSimilarityPure(vec, axes.xNeg)
      : cosineSimilarityPure(vec, axes.xPos);
    const y = axes.yNeg
      ? cosineSimilarityPure(vec, axes.yPos) - cosineSimilarityPure(vec, axes.yNeg)
      : cosineSimilarityPure(vec, axes.yPos);
    return { x, y };
  });

  return normalizePoints2D(raw);
}

/** Splits 2D points into 4 quadrants: 0=TR, 1=TL, 2=BL, 3=BR. */
export function assignQuadrants2D(points: Point2D[]): number[] {
  if (points.length === 0) return [];
  const xs = points.map((p) => p.x).sort((a, b) => a - b);
  const ys = points.map((p) => p.y).sort((a, b) => a - b);
  const midX = xs[Math.floor(xs.length / 2)];
  const midY = ys[Math.floor(ys.length / 2)];

  return points.map((p) => {
    const right = p.x >= midX;
    const top = p.y >= midY;
    if (top && right) return 0;
    if (top && !right) return 1;
    if (!top && !right) return 2;
    return 3;
  });
}

function normalizeVector(vec: readonly number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  const len = Math.sqrt(norm);
  if (len === 0) return vec.map(() => 0);
  return vec.map((v) => v / len);
}

/** Deterministic K-Means++ using cosine distance on high-dimensional embeddings. */
export function kMeansCosine(
  embeddings: readonly (readonly number[])[],
  requestedK: number,
  maxIterations = 25,
  seed = 42
): number[] {
  const n = embeddings.length;
  if (n === 0) return [];
  const k = Math.max(1, Math.min(requestedK, n));
  if (k === 1) return new Array<number>(n).fill(0);

  const dims = embeddings[0].length;
  const normed = embeddings.map(normalizeVector);
  const rand = createSeededRandom(seed);

  const centroids: number[][] = [];
  centroids.push([...normed[Math.floor(rand() * n)]]);

  const minDistSq = new Float64Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    const last = centroids[c - 1];
    let total = 0;
    for (let i = 0; i < n; i++) {
      let dot = 0;
      const v = normed[i];
      for (let d = 0; d < dims; d++) dot += v[d] * last[d];
      const dist = Math.max(0, 1 - dot);
      const distSq = dist * dist;
      if (distSq < minDistSq[i]) minDistSq[i] = distSq;
      total += minDistSq[i];
    }
    if (total <= 1e-12) {
      centroids.push([...normed[c % n]]);
      continue;
    }
    let threshold = rand() * total;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      threshold -= minDistSq[i];
      if (threshold <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push([...normed[chosen]]);
  }

  const assignments = new Array<number>(n).fill(0);

  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const v = normed[i];
      let bestCluster = 0;
      let bestSim = -Infinity;
      for (let c = 0; c < k; c++) {
        const cent = centroids[c];
        let dot = 0;
        for (let d = 0; d < dims; d++) dot += v[d] * cent[d];
        if (dot > bestSim) {
          bestSim = dot;
          bestCluster = c;
        }
      }
      if (assignments[i] !== bestCluster) {
        assignments[i] = bestCluster;
        changed = true;
      }
    }

    if (!changed) break;

    const sums = Array.from({ length: k }, () => new Float64Array(dims));
    const counts = new Int32Array(k);
    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      counts[c]++;
      const v = normed[i];
      const sum = sums[c];
      for (let d = 0; d < dims; d++) sum[d] += v[d];
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) continue;
      centroids[c] = normalizeVector(Array.from(sums[c]));
    }
  }

  return assignments;
}

/** Deterministic K-Means++ in 2D Euclidean space (fast enough for client-side re-clustering). */
export function kMeansEuclidean2D(
  points: readonly Point2D[],
  requestedK: number,
  maxIterations = 25,
  seed = 42
): number[] {
  const n = points.length;
  if (n === 0) return [];
  const k = Math.max(1, Math.min(requestedK, n));
  if (k === 1) return new Array<number>(n).fill(0);

  const rand = createSeededRandom(seed);
  const centroids: Point2D[] = [{ ...points[Math.floor(rand() * n)] }];

  const minDistSq = new Float64Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    const last = centroids[c - 1];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const dx = points[i].x - last.x;
      const dy = points[i].y - last.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < minDistSq[i]) minDistSq[i] = d2;
      total += minDistSq[i];
    }
    if (total <= 1e-12) {
      centroids.push({ ...points[c % n] });
      continue;
    }
    let threshold = rand() * total;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      threshold -= minDistSq[i];
      if (threshold <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push({ ...points[chosen] });
  }

  const assignments = new Array<number>(n).fill(0);
  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestCluster = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const dx = points[i].x - centroids[c].x;
        const dy = points[i].y - centroids[c].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDist) {
          bestDist = d2;
          bestCluster = c;
        }
      }
      if (assignments[i] !== bestCluster) {
        assignments[i] = bestCluster;
        changed = true;
      }
    }
    if (!changed) break;

    const sumX = new Float64Array(k);
    const sumY = new Float64Array(k);
    const counts = new Int32Array(k);
    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      counts[c]++;
      sumX[c] += points[i].x;
      sumY[c] += points[i].y;
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = { x: sumX[c] / counts[c], y: sumY[c] / counts[c] };
      }
    }
  }

  return assignments;
}

/**
 * Quantizes normalized embeddings into Int8 (-127..127) and encodes as Base64.
 * ~4x smaller than Float32 (~460 KB for 600 x 768 songs) with <0.001 cosine error.
 */
export function encodeEmbeddingsInt8Base64(
  embeddings: readonly (readonly number[])[]
): { base64: string; dims: number } {
  const n = embeddings.length;
  if (n === 0) return { base64: "", dims: 0 };
  const dims = embeddings[0].length;
  const bytes = new Uint8Array(n * dims);
  let offset = 0;

  for (let i = 0; i < n; i++) {
    const vec = embeddings[i];
    let maxAbs = 0;
    for (let d = 0; d < dims; d++) {
      const a = Math.abs(vec[d]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = maxAbs > 1e-9 ? 127 / maxAbs : 0;
    for (let d = 0; d < dims; d++) {
      const q = Math.max(-127, Math.min(127, Math.round(vec[d] * scale)));
      bytes[offset++] = q & 0xff;
    }
  }

  return {
    base64: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
      "base64"
    ),
    dims,
  };
}

/** Decodes Int8 Base64 embeddings back into number[][] in the browser or Node. */
export function decodeEmbeddingsInt8Base64(
  base64: string,
  count: number,
  dims: number
): number[][] {
  if (!base64 || count === 0 || dims === 0) return [];
  let bytes: Uint8Array;
  if (typeof window !== "undefined" && typeof window.atob === "function") {
    const binary = window.atob(base64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    bytes = new Uint8Array(Buffer.from(base64, "base64"));
  }

  const int8 = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const result: number[][] = new Array(count);
  for (let i = 0; i < count; i++) {
    const vec = new Array<number>(dims);
    const base = i * dims;
    for (let d = 0; d < dims; d++) {
      vec[d] = int8[base + d] / 127;
    }
    result[i] = vec;
  }
  return result;
}

/** Finds top-K nearest neighbors locally from in-memory embeddings. */
export function findNearestNeighborsLocal(
  embeddings: readonly (readonly number[])[],
  targetIdx: number,
  limit = 5
): Array<{ index: number; score: number }> {
  if (targetIdx < 0 || targetIdx >= embeddings.length) return [];
  const target = embeddings[targetIdx];
  const scored: Array<{ index: number; score: number }> = [];
  for (let i = 0; i < embeddings.length; i++) {
    if (i === targetIdx) continue;
    scored.push({
      index: i,
      score: cosineSimilarityPure(target, embeddings[i]),
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}
