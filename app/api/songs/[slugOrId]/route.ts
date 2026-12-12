import { requireAdmin, requirePermission, requireSongEditor } from "@/lib/auth-guard";
import { canEditSongs, canUseHolyrics } from "@/lib/permissions";
import { resolveSongIdBySlugOrId, withSongRevision } from "@/lib/song-revisions";
import { archiveSong, restoreSong, retrieveSong, updateSongInfo } from "@/prisma/data";
import { NextRequest } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  const { slugOrId } = await params;
  const song = await retrieveSong(slugOrId, {
    includeArrangements:
      request.nextUrl.searchParams.get("forceIncludeFirstLine") === "true",
    includeUnits: request.nextUrl.searchParams.get("includeUnits") === "true",
  });
  if (!song) {
    return new Response("Song not found", { status: 404 });
  }
  return new Response(JSON.stringify(song), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  const { slugOrId } = await params;
  const body = await request.json();

  if (body.isDeleted === true || body.isDeleted === false) {
    const guard = await requireAdmin();
    if (!guard.ok) return guard.response;

    if (body.isDeleted === true) {
      await archiveSong(slugOrId);
    } else {
      await restoreSong(slugOrId);
    }
    return Response.json({ success: true });
  }

  // Vincular ou desvincular do Holyrics, sozinho, também é da equipe de Mídia.
  const onlyHolyricsLink = Object.keys(body).join() === "holyricsId";
  const guard = onlyHolyricsLink
    ? await requirePermission((roles) => canEditSongs(roles) || canUseHolyrics(roles))
    : await requireSongEditor();
  if (!guard.ok) return guard.response;

  if (body.title !== undefined || "artist" in body || Array.isArray(body.tagIds) || "holyricsId" in body) {
    const data: { title?: string; artist?: string | null; tagIds?: number[]; holyricsId?: string | null } = {};
    if (body.title !== undefined) data.title = body.title;
    if ("artist" in body) data.artist = body.artist ?? null;
    if (Array.isArray(body.tagIds)) data.tagIds = body.tagIds;
    if ("holyricsId" in body) data.holyricsId = body.holyricsId ?? null;

    if (onlyHolyricsLink) {
      await updateSongInfo(slugOrId, data);
    } else {
      const songId = await resolveSongIdBySlugOrId(slugOrId);
      await withSongRevision(
        songId,
        { action: "edit_info", authorId: guard.userId },
        () => updateSongInfo(slugOrId, data)
      );
    }
    return Response.json({ success: true });
  }

  return new Response("Bad request", { status: 400 });
}
