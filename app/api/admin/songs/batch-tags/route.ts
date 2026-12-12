import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import { scheduleSongEmbeddingSync } from "@/lib/song-embeddings";
import prisma from "@/prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const batchTagsSchema = z.object({
  songIds: z.array(z.number().int().positive()).min(1).max(500),
  tagId: z.number().int().positive(),
  action: z.enum(["add", "remove"]).default("add"),
});

export async function POST(request: NextRequest) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessAdmin(live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = batchTagsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { songIds, tagId, action } = parsed.data;
  const uniqueSongIds = Array.from(new Set(songIds));

  const tag = await prisma.tag.findUnique({
    where: { id: tagId },
    select: {
      id: true,
      group: {
        select: {
          selection: true,
          tags: { select: { id: true } },
        },
      },
    },
  });

  if (!tag) {
    return NextResponse.json({ error: "Tag not found" }, { status: 404 });
  }

  const siblingTagIdsToDisconnect =
    action === "add" && tag.group.selection === "SINGLE"
      ? tag.group.tags.map((t) => t.id).filter((id) => id !== tag.id)
      : [];

  await prisma.$transaction(
    uniqueSongIds.map((songId) =>
      prisma.song.update({
        where: { id: songId },
        data: {
          tags:
            action === "add"
              ? {
                  connect: { id: tag.id },
                  ...(siblingTagIdsToDisconnect.length > 0
                    ? {
                        disconnect: siblingTagIdsToDisconnect.map((id) => ({
                          id,
                        })),
                      }
                    : {}),
                }
              : {
                  disconnect: { id: tag.id },
                },
        },
      })
    )
  );

  // Sync embeddings in background (capped to avoid bursting Gemini API on huge batches)
  if (uniqueSongIds.length <= 20) {
    for (const songId of uniqueSongIds) {
      scheduleSongEmbeddingSync(songId);
    }
  }

  return NextResponse.json({
    ok: true,
    songIds: uniqueSongIds,
    tagId: tag.id,
    action,
    disconnectedTagIds: siblingTagIdsToDisconnect,
  });
}
