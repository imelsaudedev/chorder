import { requireAdmin } from "@/lib/auth-guard";
import {
  type SongSnapshot,
  diffSongSnapshots,
} from "@/lib/song-revision-diff";
import {
  captureSongSnapshot,
  resolveSongIdBySlugOrId,
} from "@/lib/song-revisions";
import prisma from "@/prisma/client";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  {
    params,
  }: { params: Promise<{ slugOrId: string; revisionId: string }> }
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const { slugOrId, revisionId: revisionIdStr } = await params;
  const revisionId = parseInt(revisionIdStr, 10);
  if (Number.isNaN(revisionId) || revisionId <= 0) {
    return NextResponse.json({ error: "Invalid revision ID" }, { status: 400 });
  }

  const songId = await resolveSongIdBySlugOrId(slugOrId);
  if (!songId) {
    return NextResponse.json({ error: "Song not found" }, { status: 404 });
  }

  const revision = await prisma.songRevision.findFirst({
    where: { id: revisionId, songId },
  });
  if (!revision) {
    return NextResponse.json({ error: "Revision not found" }, { status: 404 });
  }

  const [previousRevision, currentSnapshot] = await Promise.all([
    prisma.songRevision.findFirst({
      where: { songId, version: { lt: revision.version } },
      orderBy: { version: "desc" },
    }),
    captureSongSnapshot(songId),
  ]);

  const targetSnapshot = revision.snapshot as unknown as SongSnapshot;
  const previousSnapshot = previousRevision
    ? (previousRevision.snapshot as unknown as SongSnapshot)
    : null;

  const diffFromPrevious = diffSongSnapshots(previousSnapshot, targetSnapshot);
  const diffAgainstCurrent = currentSnapshot
    ? diffSongSnapshots(currentSnapshot, targetSnapshot)
    : null;

  const referencedTagIds = Array.from(
    new Set([
      ...targetSnapshot.tagIds,
      ...(previousSnapshot?.tagIds ?? []),
      ...(currentSnapshot?.tagIds ?? []),
    ])
  );
  const tags =
    referencedTagIds.length > 0
      ? await prisma.tag.findMany({
          where: { id: { in: referencedTagIds } },
          select: { id: true, name: true },
        })
      : [];
  const tagNames: Record<number, string> = {};
  for (const tag of tags) {
    tagNames[tag.id] = tag.name;
  }

  return NextResponse.json({
    revision: {
      id: revision.id,
      version: revision.version,
      source: revision.source,
      action: revision.action,
      summary: revision.summary,
      authorId: revision.authorId,
      authorName: revision.authorName,
      createdAt: revision.createdAt.toISOString(),
      snapshot: targetSnapshot,
    },
    previousVersion: previousRevision?.version ?? null,
    diffFromPrevious,
    diffAgainstCurrent,
    tagNames,
  });
}
