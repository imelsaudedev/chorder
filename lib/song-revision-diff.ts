import type { SongUnitType } from "@prisma/client";

export type SongSnapshotUnit = {
  uid?: string;
  type: SongUnitType;
  content: string;
  order: number;
  notes: string | null;
  repeatCount: number;
};

export type SongSnapshotArrangement = {
  id: number;
  name: string | null;
  key: string;
  isDefault: boolean;
  youtubeUrl: string | null;
  units: SongSnapshotUnit[];
};

export type SongSnapshot = {
  title: string;
  artist: string | null;
  lyrics: string;
  tagIds: number[];
  arrangements: SongSnapshotArrangement[];
};

export type LineDiffEntry = {
  type: "equal" | "add" | "remove";
  text: string;
};

export type MetadataChange = {
  field: "title" | "artist";
  before: string | null;
  after: string | null;
};

export type ArrangementDiff = {
  arrangementId: number;
  label: string;
  status: "added" | "removed" | "modified" | "unchanged";
  keyBefore?: string;
  keyAfter?: string;
  nameBefore?: string | null;
  nameAfter?: string | null;
  isDefaultBefore?: boolean;
  isDefaultAfter?: boolean;
  youtubeBefore?: string | null;
  youtubeAfter?: string | null;
  lineDiff: LineDiffEntry[];
};

export type SongRevisionDiff = {
  hasChanges: boolean;
  metadataChanges: MetadataChange[];
  tagsAdded: number[];
  tagsRemoved: number[];
  lyricsChanged: boolean;
  arrangementDiffs: ArrangementDiff[];
};

const UNIT_TYPE_LABELS: Record<SongUnitType, string> = {
  BLOCK: "Bloco",
  INTRO: "Intro",
  VERSE: "Estrofe",
  PRECHORUS: "Pré-Refrão",
  CHORUS: "Refrão",
  BRIDGE: "Ponte",
  INTERLUDE: "Interlúdio",
  SOLO: "Solo",
  ENDING: "Final",
  TEXT: "Texto",
};

export function formatArrangementAsText(arr: SongSnapshotArrangement): string {
  const sortedUnits = [...arr.units].sort((a, b) => a.order - b.order);
  return sortedUnits
    .map((u) => {
      const headerParts = [UNIT_TYPE_LABELS[u.type] ?? u.type];
      if (u.repeatCount > 1) headerParts.push(`${u.repeatCount}x`);
      if (u.notes?.trim()) headerParts.push(`(${u.notes.trim()})`);
      const header = `[${headerParts.join(" · ")}]`;
      return `${header}\n${u.content.trimEnd()}`;
    })
    .join("\n\n");
}

function canonicalizeSnapshot(s: SongSnapshot) {
  return {
    title: s.title,
    artist: s.artist ?? null,
    lyrics: s.lyrics,
    tagIds: [...s.tagIds].sort((a, b) => a - b),
    arrangements: [...s.arrangements]
      .sort((a, b) => a.id - b.id)
      .map((a) => ({
        id: a.id,
        name: a.name ?? null,
        key: a.key,
        isDefault: a.isDefault,
        youtubeUrl: a.youtubeUrl ?? null,
        units: [...a.units]
          .sort((u1, u2) => u1.order - u2.order)
          .map((u) => ({
            type: u.type,
            content: u.content,
            order: u.order,
            notes: u.notes ?? null,
            repeatCount: u.repeatCount,
          })),
      })),
  };
}

export function areSongSnapshotsEqual(
  a: SongSnapshot,
  b: SongSnapshot
): boolean {
  return (
    JSON.stringify(canonicalizeSnapshot(a)) ===
    JSON.stringify(canonicalizeSnapshot(b))
  );
}

/**
 * Simple LCS line-by-line diff suitable for song chord sheets (~20–200 lines).
 */
export function diffLines(beforeText: string, afterText: string): LineDiffEntry[] {
  const a = beforeText === "" ? [] : beforeText.split("\n");
  const b = afterText === "" ? [] : afterText.split("\n");
  const m = a.length;
  const n = b.length;

  // Guard against huge inputs with a simple fallback
  if (m * n > 250_000) {
    return [
      ...a.map((text): LineDiffEntry => ({ type: "remove", text })),
      ...b.map((text): LineDiffEntry => ({ type: "add", text })),
    ];
  }

  const dp: Uint32Array[] = Array.from(
    { length: m + 1 },
    () => new Uint32Array(n + 1)
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: LineDiffEntry[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "equal", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "remove", text: a[i] });
      i++;
    } else {
      result.push({ type: "add", text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: "remove", text: a[i++] });
  }
  while (j < n) {
    result.push({ type: "add", text: b[j++] });
  }

  return result;
}

export function diffSongSnapshots(
  before: SongSnapshot | null,
  after: SongSnapshot
): SongRevisionDiff {
  const metadataChanges: MetadataChange[] = [];
  if (before) {
    if (before.title !== after.title) {
      metadataChanges.push({
        field: "title",
        before: before.title,
        after: after.title,
      });
    }
    if ((before.artist ?? null) !== (after.artist ?? null)) {
      metadataChanges.push({
        field: "artist",
        before: before.artist ?? null,
        after: after.artist ?? null,
      });
    }
  }

  const beforeTags = new Set(before?.tagIds ?? []);
  const afterTags = new Set(after.tagIds);
  const tagsAdded = before
    ? after.tagIds.filter((id) => !beforeTags.has(id))
    : [];
  const tagsRemoved = before
    ? before.tagIds.filter((id) => !afterTags.has(id))
    : [];

  const beforeArrMap = new Map(
    (before?.arrangements ?? []).map((a) => [a.id, a])
  );
  const afterArrMap = new Map(after.arrangements.map((a) => [a.id, a]));
  const allIds = Array.from(
    new Set([
      ...(before?.arrangements ?? []).map((a) => a.id),
      ...after.arrangements.map((a) => a.id),
    ])
  );

  const arrangementDiffs: ArrangementDiff[] = [];

  for (const id of allIds) {
    const bArr = beforeArrMap.get(id);
    const aArr = afterArrMap.get(id);

    if (!bArr && aArr) {
      const text = formatArrangementAsText(aArr);
      arrangementDiffs.push({
        arrangementId: id,
        label: aArr.name?.trim() || (aArr.isDefault ? "Padrão" : `Arranjo #${id}`),
        status: before ? "added" : "unchanged",
        keyAfter: aArr.key,
        nameAfter: aArr.name,
        isDefaultAfter: aArr.isDefault,
        youtubeAfter: aArr.youtubeUrl,
        lineDiff: text
          ? text.split("\n").map((line) => ({
              type: before ? "add" : "equal",
              text: line,
            }))
          : [],
      });
      continue;
    }

    if (bArr && !aArr) {
      const text = formatArrangementAsText(bArr);
      arrangementDiffs.push({
        arrangementId: id,
        label: bArr.name?.trim() || (bArr.isDefault ? "Padrão" : `Arranjo #${id}`),
        status: "removed",
        keyBefore: bArr.key,
        nameBefore: bArr.name,
        isDefaultBefore: bArr.isDefault,
        youtubeBefore: bArr.youtubeUrl,
        lineDiff: text
          ? text.split("\n").map((line) => ({ type: "remove", text: line }))
          : [],
      });
      continue;
    }

    if (bArr && aArr) {
      const beforeText = formatArrangementAsText(bArr);
      const afterText = formatArrangementAsText(aArr);
      const lineDiff = diffLines(beforeText, afterText);
      const textChanged = lineDiff.some((l) => l.type !== "equal");
      const metaChanged =
        bArr.key !== aArr.key ||
        (bArr.name ?? null) !== (aArr.name ?? null) ||
        bArr.isDefault !== aArr.isDefault ||
        (bArr.youtubeUrl ?? null) !== (aArr.youtubeUrl ?? null);

      arrangementDiffs.push({
        arrangementId: id,
        label: aArr.name?.trim() || (aArr.isDefault ? "Padrão" : `Arranjo #${id}`),
        status: textChanged || metaChanged ? "modified" : "unchanged",
        keyBefore: bArr.key,
        keyAfter: aArr.key,
        nameBefore: bArr.name,
        nameAfter: aArr.name,
        isDefaultBefore: bArr.isDefault,
        isDefaultAfter: aArr.isDefault,
        youtubeBefore: bArr.youtubeUrl,
        youtubeAfter: aArr.youtubeUrl,
        lineDiff,
      });
    }
  }

  const lyricsChanged = before !== null && before.lyrics !== after.lyrics;

  const hasChanges =
    metadataChanges.length > 0 ||
    tagsAdded.length > 0 ||
    tagsRemoved.length > 0 ||
    lyricsChanged ||
    arrangementDiffs.some((d) => d.status !== "unchanged");

  return {
    hasChanges,
    metadataChanges,
    tagsAdded,
    tagsRemoved,
    lyricsChanged,
    arrangementDiffs,
  };
}
