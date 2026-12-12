import { requireSongEditor } from "@/lib/auth-guard";
import { withSongRevision } from "@/lib/song-revisions";
import prisma from "@/prisma/client";
import { duplicateArrangement } from "@/prisma/data";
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

  const existing = await prisma.songArrangement.findUnique({
    where: { id: arrangementId },
    select: { songId: true, name: true, isServiceArrangement: true },
  });
  const trackedSongId =
    existing && !existing.isServiceArrangement ? existing.songId : null;

  const duplicatedArrangement = await withSongRevision(
    trackedSongId,
    {
      action: "duplicate_arrangement",
      summary: existing?.name?.trim() || null,
      authorId: guard.userId,
    },
    () => duplicateArrangement(arrangementId)
  );
  return new Response(JSON.stringify(duplicatedArrangement), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
