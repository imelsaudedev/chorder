import { requireSongEditor } from "@/lib/auth-guard";
import { withSongRevision } from "@/lib/song-revisions";
import prisma from "@/prisma/client";
import { makeArrangementDefault } from "@/prisma/data";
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

  await withSongRevision(
    trackedSongId,
    {
      action: "set_default_arrangement",
      summary: existing?.name?.trim() || null,
      authorId: guard.userId,
    },
    () => makeArrangementDefault(arrangementId)
  );

  return new Response(JSON.stringify({ isDefault: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
