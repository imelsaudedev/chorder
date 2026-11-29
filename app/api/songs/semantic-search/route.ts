import { getLiveUserAuth } from "@/lib/auth-guard";
import { canEditSongs, canSeeUsageStats } from "@/lib/permissions";
import {
  checkSemanticSearchRateLimit,
  semanticSearchSongs,
} from "@/lib/song-embeddings";
import { NextRequest, NextResponse } from "next/server";

const MIN_QUERY_LENGTH = 4;

export async function GET(request: NextRequest) {
  const live = await getLiveUserAuth();
  // Restrito a usuários logados para proteger a quota do free tier contra bots/crawlers.
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const query = (request.nextUrl.searchParams.get("query") || "").trim();
  if (query.length < MIN_QUERY_LENGTH) {
    return NextResponse.json({ songs: [] });
  }

  const rate = checkSemanticSearchRateLimit(live.userId);
  if (!rate.allowed) {
    return NextResponse.json(
      { songs: [], unavailable: true, rateLimited: true },
      { status: 429 }
    );
  }

  const excludedSongSlugs = (
    request.nextUrl.searchParams.get("excludedSongSlugs") || ""
  )
    .split(",")
    .map((slug) => slug.trim())
    .filter(Boolean);

  const tagIds = (request.nextUrl.searchParams.get("tagIds") || "")
    .split(",")
    .map((id) => parseInt(id, 10))
    .filter((id) => !Number.isNaN(id));

  const withUsageStats =
    request.nextUrl.searchParams.get("withUsageStats") === "true" &&
    canSeeUsageStats(live.roles);

  try {
    const result = await semanticSearchSongs(query, {
      tagIds,
      excludedSongSlugs,
      withUsageStats,
      includeHolyricsId: canEditSongs(live.roles),
    });
    return NextResponse.json(result);
  } catch {
    // Degrada silenciosamente em caso de rate-limit (429) ou erro transitório da API externa.
    return NextResponse.json({ songs: [], unavailable: true });
  }
}
