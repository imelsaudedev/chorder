import { requireSongEditor } from "@/lib/auth-guard";
import { recordSongRevision, withSongRevision } from "@/lib/song-revisions";
import prisma from "@/prisma/client";
import { createArrangementWithSong, slugForSong } from "@/prisma/data";
import { arrangementSchema } from "@/schemas/arrangement";
import { normalizeBodyUnitUids } from "@/lib/song-unit-uid";
import { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const guard = await requireSongEditor();
  if (!guard.ok) return guard.response;

  const arrangement = arrangementSchema.parse(normalizeBodyUnitUids(await request.json()));

  if (!arrangement || !arrangement.song || !arrangement.units) {
    return new Response("Invalid arrangement data", { status: 400 });
  }

  let existingSongId: number | null =
    typeof arrangement.song.id === "number" && arrangement.song.id > 0
      ? arrangement.song.id
      : null;

  if (!existingSongId && arrangement.song.title) {
    const candidateSlug = await slugForSong(arrangement.song.title);
    const matched = await prisma.song.findUnique({
      where: { slug: candidateSlug },
      select: { id: true },
    });
    if (matched) existingSongId = matched.id;
  }

  const createdArrangement = existingSongId
    ? await withSongRevision(
        existingSongId,
        {
          action: "add_arrangement",
          summary: arrangement.name?.trim() || null,
          authorId: guard.userId,
        },
        () =>
          createArrangementWithSong(arrangement, {
            includeSong: true,
            includeUnits: true,
          })
      )
    : await createArrangementWithSong(arrangement, {
        includeSong: true,
        includeUnits: true,
      });

  if (!existingSongId && createdArrangement?.songId) {
    try {
      await recordSongRevision({
        songId: createdArrangement.songId,
        action: "create",
        authorId: guard.userId,
      });
    } catch (err) {
      console.error("[song-revisions] Failed to record creation revision:", err);
    }
  }

  return new Response(JSON.stringify(createdArrangement), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
