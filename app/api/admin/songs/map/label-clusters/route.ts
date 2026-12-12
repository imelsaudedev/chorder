import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import {
  checkSemanticSearchRateLimit,
  isSemanticSearchConfigured,
} from "@/lib/song-embeddings";
import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const labelClustersSchema = z.object({
  groups: z
    .array(
      z.object({
        key: z.string().min(1).max(60),
        titles: z.array(z.string().trim().min(1).max(120)).min(1).max(10),
      })
    )
    .min(1)
    .max(30),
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

  const groupLines = parsed.data.groups
    .map((g) => `- ${g.key}: ${g.titles.join(" | ")}`)
    .join("\n");

  const prompt = [
    "Você está nomeando clusters temáticos de músicas cristãs/de louvor em português.",
    "Para cada grupo abaixo (identificado por sua chave), sugira um rótulo curto e claro de 2 a 4 palavras que resuma o tema principal das músicas.",
    "Responda APENAS com um objeto JSON onde cada chave é a chave exata do grupo e o valor é o rótulo sugerido em português (sem aspas extras, sem numeração).",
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
      },
    });

    const rawText = (response.text ?? "{}")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const parsedJson = JSON.parse(rawText) as Record<string, unknown>;
    const labels: Record<string, string> = {};
    for (const g of parsed.data.groups) {
      const value = parsedJson[g.key];
      if (typeof value === "string" && value.trim()) {
        labels[g.key] = value.trim().slice(0, 60);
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
