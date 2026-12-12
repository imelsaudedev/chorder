import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import {
  checkSemanticSearchRateLimit,
  getCachedQueryEmbedding,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import { projectAllSongsOntoAxes } from "@/lib/song-map";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const projectSchema = z.object({
  xPos: z.string().trim().min(2).max(120),
  xNeg: z.string().trim().max(120).optional().nullable(),
  yPos: z.string().trim().min(2).max(120),
  yNeg: z.string().trim().max(120).optional().nullable(),
  vectorsOnly: z.boolean().optional(),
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
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = projectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid axes" }, { status: 400 });
  }

  const xPosTerm = parsed.data.xPos;
  const xNegTerm = parsed.data.xNeg?.trim() || null;
  const yPosTerm = parsed.data.yPos;
  const yNegTerm = parsed.data.yNeg?.trim() || null;

  try {
    const [xPos, xNeg, yPos, yNeg] = await Promise.all([
      getCachedQueryEmbedding(xPosTerm),
      xNegTerm ? getCachedQueryEmbedding(xNegTerm) : Promise.resolve(null),
      getCachedQueryEmbedding(yPosTerm),
      yNegTerm ? getCachedQueryEmbedding(yNegTerm) : Promise.resolve(null),
    ]);

    if (!xPos || !yPos || (xNegTerm && !xNeg) || (yNegTerm && !yNeg)) {
      return NextResponse.json(
        { error: "Could not compute axis embeddings" },
        { status: 502 }
      );
    }

    if (parsed.data.vectorsOnly) {
      return NextResponse.json({
        axisVectors: { xPos, xNeg, yPos, yNeg },
        axes: {
          xPos: xPosTerm,
          xNeg: xNegTerm,
          yPos: yPosTerm,
          yNeg: yNegTerm,
        },
      });
    }

    const coordinates = await projectAllSongsOntoAxes({
      xPos,
      xNeg,
      yPos,
      yNeg,
    });

    return NextResponse.json({
      coordinates,
      axisVectors: { xPos, xNeg, yPos, yNeg },
      axes: {
        xPos: xPosTerm,
        xNeg: xNegTerm,
        yPos: yPosTerm,
        yNeg: yNegTerm,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to project songs onto axes" },
      { status: 502 }
    );
  }
}
