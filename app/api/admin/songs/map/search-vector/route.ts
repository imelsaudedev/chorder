import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import {
  checkSemanticSearchRateLimit,
  getCachedQueryEmbedding,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const searchVectorSchema = z.object({
  query: z.string().trim().min(2).max(160),
});

export async function POST(request: NextRequest) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessAdmin(live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isSemanticSearchConfigured()) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY not configured" },
      { status: 503 }
    );
  }

  const rate = checkSemanticSearchRateLimit(live.userId);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = searchVectorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  try {
    const vector = await getCachedQueryEmbedding(parsed.data.query);
    if (!vector) {
      return NextResponse.json(
        { error: "Could not compute query embedding" },
        { status: 502 }
      );
    }
    return NextResponse.json({ vector, query: parsed.data.query });
  } catch {
    return NextResponse.json(
      { error: "Failed to embed query" },
      { status: 502 }
    );
  }
}
