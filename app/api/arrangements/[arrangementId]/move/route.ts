import { requireSongEditor } from "@/lib/auth-guard";
import {
  ensureInitialSongRevision,
  recordSongRevision,
  resolveSongIdBySlugOrId,
} from "@/lib/song-revisions";
import prisma from "@/prisma/client";
import { moveArrangement } from "@/prisma/data";
import { NextRequest } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ arrangementId: string }> }
) {
  const guard = await requireSongEditor();
  if (!guard.ok) return guard.response;

  const { arrangementId: arrangementIdStr } = await params;
  const arrangementId = parseInt(arrangementIdStr);
  if (isNaN(arrangementId)) {
    return new Response("Invalid arrangement ID", { status: 400 });
  }
  const { targetSong }: { targetSong: string } = await request.json();
  if (!targetSong?.length) {
    return new Response("Target song is required", { status: 400 });
  }

  const [sourceArr, targetSongId] = await Promise.all([
    prisma.songArrangement.findUnique({
      where: { id: arrangementId },
      select: { songId: true, name: true, isServiceArrangement: true },
    }),
    resolveSongIdBySlugOrId(targetSong),
  ]);

  const isCatalogArr = sourceArr && !sourceArr.isServiceArrangement;
  const sourceSongId = isCatalogArr ? sourceArr.songId : null;
  const destSongId = isCatalogArr ? targetSongId : null;

  if (sourceSongId) {
    await ensureInitialSongRevision(sourceSongId).catch((err) =>
      console.error("[song-revisions] Failed initial capture on move source:", err)
    );
  }
  if (destSongId && destSongId !== sourceSongId) {
    await ensureInitialSongRevision(destSongId).catch((err) =>
      console.error("[song-revisions] Failed initial capture on move dest:", err)
    );
  }

  await moveArrangement(arrangementId, targetSong);

  const arrName = sourceArr?.name?.trim() || null;
  if (sourceSongId) {
    await recordSongRevision({
      songId: sourceSongId,
      action: "move_arrangement_out",
      summary: arrName,
      authorId: guard.userId,
    }).catch((err) =>
      console.error("[song-revisions] Failed post capture on move source:", err)
    );
  }
  if (destSongId && destSongId !== sourceSongId) {
    await recordSongRevision({
      songId: destSongId,
      action: "move_arrangement_in",
      summary: arrName,
      authorId: guard.userId,
    }).catch((err) =>
      console.error("[song-revisions] Failed post capture on move dest:", err)
    );
  }

  return new Response(JSON.stringify({ moved: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
