import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import {
  backfillSongEmbeddingsBatch,
  getSongEmbeddingsStatus,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const postSchema = z
  .object({
    batchSize: z.number().int().min(1).max(30).optional(),
  })
  .optional();

export async function GET() {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessAdmin(live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const status = await getSongEmbeddingsStatus();
  return NextResponse.json(status);
}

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

  const body = await request.json().catch(() => ({}));
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const result = await backfillSongEmbeddingsBatch(parsed.data?.batchSize ?? 15);
  return NextResponse.json(result);
}
