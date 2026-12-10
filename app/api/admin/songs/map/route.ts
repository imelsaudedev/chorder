import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import {
  type UmapGranularity,
  getAdminSongsMapData,
} from "@/lib/song-map";
import { NextRequest, NextResponse } from "next/server";

function parseGranularity(raw: string | null): UmapGranularity {
  if (raw === "local" || raw === "global") return raw;
  return "balanced";
}

export async function GET(request: NextRequest) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessAdmin(live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rawK = request.nextUrl.searchParams.get("k");
  const parsedK = rawK ? parseInt(rawK, 10) : 6;
  const k = Number.isNaN(parsedK) ? 6 : Math.max(2, Math.min(30, parsedK));

  const rawDims = request.nextUrl.searchParams.get("dims");
  const dims: 2 | 3 = rawDims === "2" ? 2 : 3;

  const granularity = parseGranularity(
    request.nextUrl.searchParams.get("granularity")
  );

  const data = await getAdminSongsMapData(k, { dims, granularity });
  return NextResponse.json(data);
}
