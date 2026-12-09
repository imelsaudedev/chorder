import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import { getNearestSongNeighbors } from "@/lib/song-map";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessAdmin(live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rawId = request.nextUrl.searchParams.get("songId");
  const songId = rawId ? parseInt(rawId, 10) : NaN;
  if (Number.isNaN(songId)) {
    return NextResponse.json({ error: "Invalid songId" }, { status: 400 });
  }

  const neighbors = await getNearestSongNeighbors(songId, 5);
  return NextResponse.json({ neighbors });
}
