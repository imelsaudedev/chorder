import { requireServiceMediaEditor } from "@/lib/auth-guard";
import { parseMediaFunctionFields, withPreferredPeople, type MediaFunctionFields } from "@/lib/media-functions";
import prisma from "@/prisma/client";
import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

export async function GET() {
  const guard = await requireServiceMediaEditor();
  if (!guard.ok) return guard.response;
  return Response.json(await withPreferredPeople(await prisma.mediaFunction.findMany({ orderBy: { order: "asc" } })));
}

export async function POST(request: NextRequest) {
  const guard = await requireServiceMediaEditor();
  if (!guard.ok) return guard.response;

  const fields = parseMediaFunctionFields(await request.json().catch(() => null), { partial: false });
  if ("error" in fields) return Response.json({ error: fields.error }, { status: 400 });

  // Sem `partial`, o parser sempre devolve todos os campos.
  const data = fields.data as MediaFunctionFields;
  if (await prisma.mediaFunction.findUnique({ where: { name: data.name } })) {
    return Response.json({ error: "Função já existe" }, { status: 409 });
  }
  const last = await prisma.mediaFunction.findFirst({
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const created = await prisma.mediaFunction.create({
    data: { ...data, preferred: data.preferred as unknown as Prisma.InputJsonValue, order: (last?.order ?? -1) + 1 },
  });
  const [withPeople] = await withPreferredPeople([created]);
  return Response.json(withPeople, { status: 201 });
}
