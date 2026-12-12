import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import { getAdminSongsMapData } from "@/lib/song-map";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessAdmin(live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rawK = request.nextUrl.searchParams.get("k");
  const parsedK = rawK ? parseInt(rawK, 10) : 15;
  const k = Number.isNaN(parsedK) ? 15 : Math.max(2, Math.min(30, parsedK));

  const rawDims = request.nextUrl.searchParams.get("dims");
  const dims: 2 | 3 = rawDims === "2" ? 2 : 3;

  const data = await getAdminSongsMapData(k, { dims });
  return NextResponse.json(data);
}
