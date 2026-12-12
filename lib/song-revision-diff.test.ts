import {
  type SongSnapshot,
  areSongSnapshotsEqual,
  diffLines,
  diffSongSnapshots,
} from "./song-revision-diff";
import { describe, expect, it } from "vitest";

const baseSnapshot: SongSnapshot = {
  title: "Graça Maravilhosa",
  artist: "Autor A",
  lyrics: "Linha 1\nLinha 2",
  tagIds: [1, 2],
  arrangements: [
    {
      id: 10,
      name: "Padrão",
      key: "G",
      isDefault: true,
      youtubeUrl: null,
      units: [
        {
          uid: "u-1",
          type: "VERSE",
          content: "[G]Linha 1\n[C]Linha 2",
          order: 0,
          notes: null,
          repeatCount: 1,
        },
      ],
    },
  ],
};

describe("song-revision-diff", () => {
  it("detects identical snapshots regardless of tag order", () => {
    const reordered: SongSnapshot = {
      ...baseSnapshot,
      tagIds: [2, 1],
    };
    expect(areSongSnapshotsEqual(baseSnapshot, reordered)).toBe(true);
  });

  it("computes line-by-line diffs cleanly", () => {
    const diff = diffLines("A\nB\nC", "A\nB2\nC\nD");
    expect(diff).toEqual([
      { type: "equal", text: "A" },
      { type: "remove", text: "B" },
      { type: "add", text: "B2" },
      { type: "equal", text: "C" },
      { type: "add", text: "D" },
    ]);
  });

  it("diffs metadata, tags, key, and chord content between snapshots", () => {
    const updated: SongSnapshot = {
      ...baseSnapshot,
      title: "Graça Sem Fim",
      tagIds: [2, 3],
      arrangements: [
        {
          ...baseSnapshot.arrangements[0],
          key: "A",
          units: [
            {
              uid: "u-1",
              type: "VERSE",
              content: "[A]Linha 1\n[D]Linha 2 modificada",
              order: 0,
              notes: null,
              repeatCount: 1,
            },
          ],
        },
      ],
    };

    const diff = diffSongSnapshots(baseSnapshot, updated);
    expect(diff.hasChanges).toBe(true);
    expect(diff.metadataChanges).toEqual([
      { field: "title", before: "Graça Maravilhosa", after: "Graça Sem Fim" },
    ]);
    expect(diff.tagsAdded).toEqual([3]);
    expect(diff.tagsRemoved).toEqual([1]);
    expect(diff.arrangementDiffs).toHaveLength(1);
    expect(diff.arrangementDiffs[0].status).toBe("modified");
    expect(diff.arrangementDiffs[0].keyBefore).toBe("G");
    expect(diff.arrangementDiffs[0].keyAfter).toBe("A");
    expect(
      diff.arrangementDiffs[0].lineDiff.some((l) => l.type === "add")
    ).toBe(true);
    expect(
      diff.arrangementDiffs[0].lineDiff.some((l) => l.type === "remove")
    ).toBe(true);
  });
});
