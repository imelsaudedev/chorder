import { requireAdmin } from "@/lib/auth-guard";
import {
  InvalidSongSnapshotError,
  resolveSongIdBySlugOrId,
  restoreSongRevision,
} from "@/lib/song-revisions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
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

  try {
    const result = await restoreSongRevision({
      songId,
      revisionId,
      authorId: guard.userId,
    });

    if (!result) {
      return NextResponse.json(
        { error: "Revision not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      restoredFromVersion: result.restoredFromVersion,
      newVersion: result.revision?.version ?? null,
      activeArrangementIds: result.activeArrangementIds,
      defaultArrangementId: result.defaultArrangementId,
    });
  } catch (err) {
    if (err instanceof InvalidSongSnapshotError) {
      return NextResponse.json(
        { error: "Invalid revision snapshot" },
        { status: 422 }
      );
    }
    throw err;
  }
}
