import { scheduleSongEmbeddingSync } from "@/lib/song-embeddings";
import {
  type SongSnapshot,
  areSongSnapshotsEqual,
} from "@/lib/song-revision-diff";
import prisma from "@/prisma/client";
import type { Prisma, SongRevisionSource, SongUnitType } from "@prisma/client";
import { z } from "zod";

const SONG_UNIT_TYPES: readonly [SongUnitType, ...SongUnitType[]] = [
  "BLOCK",
  "INTRO",
  "VERSE",
  "PRECHORUS",
  "CHORUS",
  "BRIDGE",
  "INTERLUDE",
  "SOLO",
  "ENDING",
  "TEXT",
];

export const songSnapshotSchema = z.object({
  title: z.string().min(1),
  artist: z.string().nullable(),
  lyrics: z.string(),
  tagIds: z.array(z.number().int().positive()),
  arrangements: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string().nullable(),
      key: z.string(),
      isDefault: z.boolean(),
      youtubeUrl: z.string().nullable(),
      units: z.array(
        z.object({
          uid: z.string().optional(),
          type: z.enum(SONG_UNIT_TYPES),
          content: z.string(),
          order: z.number().int(),
          notes: z.string().nullable(),
          repeatCount: z.number().int().min(1),
        })
      ),
    })
  ),
});

export type SongRevisionActor = {
  authorId?: string | null;
  authorName?: string | null;
  source?: SongRevisionSource;
};

export async function resolveSongIdBySlugOrId(
  slugOrId: string
): Promise<number | null> {
  const numeric = Number(slugOrId);
  if (Number.isInteger(numeric) && numeric > 0 && String(numeric) === slugOrId) {
    const byId = await prisma.song.findUnique({
      where: { id: numeric },
      select: { id: true },
    });
    if (byId) return byId.id;
  }
  const bySlug = await prisma.song.findUnique({
    where: { slug: slugOrId },
    select: { id: true },
  });
  return bySlug?.id ?? null;
}

export async function resolveAuthorName(
  userId: string | null | undefined
): Promise<string | null> {
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });
  if (!user) return null;
  return user.name?.trim() || user.email?.trim() || null;
}

export async function captureSongSnapshot(
  songId: number,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<SongSnapshot | null> {
  const song = await db.song.findUnique({
    where: { id: songId },
    select: {
      title: true,
      artist: true,
      lyrics: true,
      tags: { select: { id: true }, orderBy: { id: "asc" } },
      arrangements: {
        where: { isServiceArrangement: false, isDeleted: false },
        orderBy: [{ isDefault: "desc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          key: true,
          isDefault: true,
          youtubeUrl: true,
          units: {
            orderBy: { order: "asc" },
            select: {
              uid: true,
              type: true,
              content: true,
              order: true,
              notes: true,
              repeatCount: true,
            },
          },
        },
      },
    },
  });

  if (!song) return null;

  return {
    title: song.title,
    artist: song.artist ?? null,
    lyrics: song.lyrics,
    tagIds: song.tags.map((t) => t.id),
    arrangements: song.arrangements.map((a) => ({
      id: a.id,
      name: a.name ?? null,
      key: a.key,
      isDefault: a.isDefault,
      youtubeUrl: a.youtubeUrl ?? null,
      units: a.units.map((u) => ({
        uid: u.uid,
        type: u.type,
        content: u.content,
        order: u.order,
        notes: u.notes ?? null,
        repeatCount: u.repeatCount,
      })),
    })),
  };
}

/**
 * Ensures pre-existing songs have a baseline version #1 captured before their
 * first tracked edit, so original lyrics/chords are never lost.
 */
export async function ensureInitialSongRevision(songId: number): Promise<void> {
  const existing = await prisma.songRevision.findFirst({
    where: { songId },
    select: { id: true },
  });
  if (existing) return;

  const snapshot = await captureSongSnapshot(songId);
  if (!snapshot) return;

  try {
    await prisma.songRevision.create({
      data: {
        songId,
        version: 1,
        source: "WEB",
        action: "initial",
        summary: null,
        authorId: null,
        authorName: null,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    // Ignore unique constraint race if another request created v1 concurrently
    const code = (err as { code?: string } | null)?.code;
    if (code !== "P2002") throw err;
  }
}

export async function recordSongRevision(params: {
  songId: number;
  action: string;
  summary?: string | null;
  authorId?: string | null;
  authorName?: string | null;
  source?: SongRevisionSource;
  force?: boolean;
}) {
  const {
    songId,
    action,
    summary = null,
    authorId = null,
    source = "WEB",
    force = false,
  } = params;

  const snapshot = await captureSongSnapshot(songId);
  if (!snapshot) return null;

  let resolvedAuthorId: string | null = authorId;
  let resolvedAuthorName = params.authorName ?? null;
  if (authorId) {
    const dbUser = await prisma.user.findUnique({
      where: { id: authorId },
      select: { id: true, name: true, email: true },
    });
    if (!dbUser) {
      resolvedAuthorId = null;
    } else if (!resolvedAuthorName) {
      resolvedAuthorName = dbUser.name?.trim() || dbUser.email?.trim() || null;
    }
  }

  const MAX_RETRIES = 5;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const latest = await prisma.songRevision.findFirst({
      where: { songId },
      orderBy: { version: "desc" },
      select: { version: true, snapshot: true },
    });

    if (
      !force &&
      latest &&
      areSongSnapshotsEqual(latest.snapshot as unknown as SongSnapshot, snapshot)
    ) {
      return null;
    }

    const nextVersion = (latest?.version ?? 0) + 1;
    try {
      return await prisma.songRevision.create({
        data: {
          songId,
          version: nextVersion,
          source,
          action,
          summary,
          authorId: resolvedAuthorId,
          authorName: resolvedAuthorName,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "P2002" && attempt < MAX_RETRIES - 1) {
        continue;
      }
      throw err;
    }
  }

  return null;
}

/**
 * Wraps a song/arrangement mutation so pre-existing songs capture v1 first,
 * and post-mutation changes are recorded as a new revision.
 */
export async function withSongRevision<T>(
  songId: number | null,
  opts: {
    action: string;
    summary?: string | null;
    authorId?: string | null;
    authorName?: string | null;
    source?: SongRevisionSource;
  },
  mutate: () => Promise<T>
): Promise<T> {
  if (songId) {
    try {
      await ensureInitialSongRevision(songId);
    } catch (err) {
      console.error("[song-revisions] Failed to capture initial revision:", err);
    }
  }

  const result = await mutate();

  if (songId) {
    try {
      await recordSongRevision({
        songId,
        action: opts.action,
        summary: opts.summary,
        authorId: opts.authorId,
        authorName: opts.authorName,
        source: opts.source ?? "WEB",
      });
    } catch (err) {
      console.error("[song-revisions] Failed to record revision:", err);
    }
  }

  return result;
}

export class InvalidSongSnapshotError extends Error {
  constructor(message = "Invalid song revision snapshot") {
    super(message);
    this.name = "InvalidSongSnapshotError";
  }
}

export async function restoreSongRevision(params: {
  songId: number;
  revisionId: number;
  authorId?: string | null;
  authorName?: string | null;
}) {
  const { songId, revisionId, authorId = null } = params;

  const target = await prisma.songRevision.findFirst({
    where: { id: revisionId, songId },
  });
  if (!target) return null;

  const parsedSnapshot = songSnapshotSchema.safeParse(target.snapshot);
  if (!parsedSnapshot.success || parsedSnapshot.data.arrangements.length === 0) {
    throw new InvalidSongSnapshotError();
  }
  const targetSnapshot: SongSnapshot = parsedSnapshot.data;

  // Normalize isDefault so that if arrangements exist, exactly one is default
  const firstDefaultIdx = targetSnapshot.arrangements.findIndex(
    (a) => a.isDefault
  );
  const effectiveDefaultIdx =
    targetSnapshot.arrangements.length > 0
      ? firstDefaultIdx >= 0
        ? firstDefaultIdx
        : 0
      : -1;

  // Ensure current state is saved before restoring so the restore itself is undoable
  await ensureInitialSongRevision(songId);
  await recordSongRevision({
    songId,
    action: "pre_restore",
    summary: null,
    authorId,
    authorName: params.authorName,
    source: "WEB",
  });

  const activeArrangementIds: number[] = [];
  let defaultArrangementId: number | null = null;

  await prisma.$transaction(async (tx) => {
    const validTags =
      targetSnapshot.tagIds.length > 0
        ? await tx.tag.findMany({
            where: { id: { in: targetSnapshot.tagIds } },
            select: { id: true },
          })
        : [];

    await tx.song.update({
      where: { id: songId },
      data: {
        title: targetSnapshot.title,
        artist: targetSnapshot.artist ?? null,
        lyrics: targetSnapshot.lyrics,
        ...(targetSnapshot.arrangements.length > 0 ? { isDeleted: false } : {}),
        tags: {
          set: validTags.map((t) => ({ id: t.id })),
        },
      },
    });

    const existingCatalogArrangements = await tx.songArrangement.findMany({
      where: { songId, isServiceArrangement: false },
      select: { id: true },
    });
    const existingIds = new Set(existingCatalogArrangements.map((a) => a.id));
    const keptIds = new Set<number>();

    for (let arrIdx = 0; arrIdx < targetSnapshot.arrangements.length; arrIdx++) {
      const arr = targetSnapshot.arrangements[arrIdx];
      const isDefault = arrIdx === effectiveDefaultIdx;
      const unitsToCreate = [...arr.units]
        .sort((a, b) => a.order - b.order)
        .map((u, idx) => ({
          type: u.type,
          content: u.content,
          order: idx + 1,
          notes: u.notes ?? null,
          repeatCount: u.repeatCount ?? 1,
          ...(u.uid ? { uid: u.uid } : {}),
        }));

      if (existingIds.has(arr.id)) {
        keptIds.add(arr.id);
        activeArrangementIds.push(arr.id);
        if (isDefault) defaultArrangementId = arr.id;
        await tx.songArrangement.update({
          where: { id: arr.id },
          data: {
            name: arr.name ?? null,
            key: arr.key,
            isDefault,
            youtubeUrl: arr.youtubeUrl ?? null,
            isDeleted: false,
          },
        });
        await tx.songUnit.deleteMany({ where: { arrangementId: arr.id } });
        if (unitsToCreate.length > 0) {
          await tx.songUnit.createMany({
            data: unitsToCreate.map((u) => ({
              ...u,
              arrangementId: arr.id,
            })),
          });
        }
      } else {
        const created = await tx.songArrangement.create({
          data: {
            songId,
            name: arr.name ?? null,
            key: arr.key,
            isDefault,
            youtubeUrl: arr.youtubeUrl ?? null,
            isDeleted: false,
            isServiceArrangement: false,
            units: { create: unitsToCreate },
          },
          select: { id: true },
        });
        keptIds.add(created.id);
        activeArrangementIds.push(created.id);
        if (isDefault) defaultArrangementId = created.id;
      }
    }

    const toSoftDelete = existingCatalogArrangements
      .map((a) => a.id)
      .filter((id) => !keptIds.has(id));
    if (toSoftDelete.length > 0) {
      await tx.songArrangement.updateMany({
        where: { id: { in: toSoftDelete } },
        data: { isDeleted: true, isDefault: false },
      });
    }
  });

  const restoredRevision = await recordSongRevision({
    songId,
    action: "restore",
    summary: `v${target.version}`,
    authorId,
    authorName: params.authorName,
    source: "RESTORE",
    force: true,
  });

  scheduleSongEmbeddingSync(songId);

  return {
    restoredFromVersion: target.version,
    revision: restoredRevision,
    activeArrangementIds,
    defaultArrangementId,
  };
}
