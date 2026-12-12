import { requireAdmin } from "@/lib/auth-guard";
import { resolveSongIdBySlugOrId } from "@/lib/song-revisions";
import prisma from "@/prisma/client";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const { slugOrId } = await params;
  const songId = await resolveSongIdBySlugOrId(slugOrId);
  if (!songId) {
    return NextResponse.json({ error: "Song not found" }, { status: 404 });
  }

  const revisions = await prisma.songRevision.findMany({
    where: { songId },
    orderBy: { version: "desc" },
    take: 100,
    select: {
      id: true,
      version: true,
      source: true,
      action: true,
      summary: true,
      authorId: true,
      authorName: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    songId,
    revisions: revisions.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}
