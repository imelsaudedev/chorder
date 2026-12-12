import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import {
  checkSemanticSearchRateLimit,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import prisma from "@/prisma/client";
import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const labelClustersSchema = z.object({
  groups: z
    .array(
      z.object({
        key: z.string().min(1).max(60),
        songIds: z.array(z.number().int().positive()).min(1).max(8),
      })
    )
    .min(1)
    .max(30),
});

function formatLyricSnippet(lyrics: string, maxChars = 140): string {
  const compact = lyrics.replace(/\s+/g, " ").trim();
  if (!compact) return "";
  if (compact.length <= maxChars) return compact;
  return `${compact.slice(0, maxChars).trimEnd()}…`;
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

  const rate = checkSemanticSearchRateLimit(live.userId);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = labelClustersSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY not configured" },
      { status: 503 }
    );
  }

  const allSongIds = Array.from(
    new Set(parsed.data.groups.flatMap((g) => g.songIds))
  );
  const songs = await prisma.song.findMany({
    where: { id: { in: allSongIds }, isDeleted: false },
    select: { id: true, title: true, lyrics: true },
  });
  const songById = new Map(songs.map((s) => [s.id, s]));

  const groupLines = parsed.data.groups
    .map((g) => {
      const entries = g.songIds
        .map((id) => songById.get(id))
        .filter((s): s is NonNullable<typeof s> => s !== undefined)
        .map((s) => {
          const snippet = formatLyricSnippet(s.lyrics);
          return snippet ? `${s.title} ("${snippet}")` : s.title;
        });
      if (entries.length === 0) return null;
      return `Grupo "${g.key}":\n${entries.map((e) => `  - ${e}`).join("\n")}`;
    })
    .filter((line): line is string => line !== null)
    .join("\n\n");

  if (!groupLines) {
    return NextResponse.json({ labels: {} });
  }

  const prompt = [
    "Você está nomeando clusters temáticos de músicas cristãs/de louvor em português.",
    "Abaixo estão as músicas mais representativas de cada grupo (título e trecho inicial da letra).",
    "Para cada grupo, sugira um rótulo curto, claro e distinto de 2 a 4 palavras em português que resuma o tema principal das músicas daquele grupo (sem numeração e sem repetir o mesmo rótulo em grupos diferentes).",
    "",
    groupLines,
  ].join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              key: { type: Type.STRING },
              label: { type: Type.STRING },
            },
            required: ["key", "label"],
          },
        },
      },
    });

    const rawText = (response.text ?? "[]")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const parsedItems = JSON.parse(rawText) as Array<{
      key?: unknown;
      label?: unknown;
    }>;

    const validKeys = new Set(parsed.data.groups.map((g) => g.key));
    const labels: Record<string, string> = {};
    if (Array.isArray(parsedItems)) {
      for (const item of parsedItems) {
        if (
          typeof item?.key === "string" &&
          validKeys.has(item.key) &&
          typeof item?.label === "string" &&
          item.label.trim()
        ) {
          labels[item.key] = item.label.trim().slice(0, 60);
        }
      }
    }

    return NextResponse.json({ labels });
  } catch (error) {
    console.error("[label-clusters] Failed to label clusters:", error);
    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      (error as { status?: unknown }).status === 429
        ? 429
        : 502;
    return NextResponse.json(
      {
        error:
          status === 429
            ? "Gemini API rate limit exceeded"
            : "Failed to label clusters",
      },
      { status }
    );
  }
}
