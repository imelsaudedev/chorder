import { requireServiceMediaEditor } from "@/lib/auth-guard";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";

// Body: { ids: number[] } — nova ordem desejada (do primeiro ao último)
export async function POST(request: NextRequest) {
  const guard = await requireServiceMediaEditor();
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const ids = body?.ids;
  if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id))) {
    return Response.json({ error: "ids obrigatório" }, { status: 400 });
  }

  await prisma.$transaction(
    ids.map((id: number, index: number) =>
      prisma.mediaFunction.update({ where: { id }, data: { order: index } })
    )
  );
  return new Response(null, { status: 204 });
}
