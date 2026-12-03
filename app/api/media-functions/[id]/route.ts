import { requireServiceMediaEditor } from "@/lib/auth-guard";
import { isMediaFunctionInUse, parseMediaFunctionFields, withPreferredPeople } from "@/lib/media-functions";
import prisma from "@/prisma/client";
import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

type Ctx = { params: Promise<{ id: string }> };

async function parseId(ctx: Ctx) {
  const id = Number((await ctx.params).id);
  return Number.isInteger(id) ? id : null;
}

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const guard = await requireServiceMediaEditor();
  if (!guard.ok) return guard.response;
  const id = await parseId(ctx);
  if (id === null) return Response.json({ error: "Id inválido" }, { status: 400 });

  const fields = parseMediaFunctionFields(await request.json().catch(() => null), { partial: true });
  if ("error" in fields) return Response.json({ error: fields.error }, { status: 400 });

  try {
    const { preferred, ...rest } = fields.data;
    const updated = await prisma.mediaFunction.update({
      where: { id },
      data: { ...rest, ...(preferred ? { preferred: preferred as unknown as Prisma.InputJsonValue } : {}) },
    });
    const [withPeople] = await withPreferredPeople([updated]);
    return Response.json(withPeople);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P2025") return Response.json({ error: "Não encontrada" }, { status: 404 });
    if (code === "P2002") return Response.json({ error: "Função já existe" }, { status: 409 });
    throw error;
  }
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const guard = await requireServiceMediaEditor();
  if (!guard.ok) return guard.response;
  const id = await parseId(ctx);
  if (id === null) return Response.json({ error: "Id inválido" }, { status: 400 });

  if (await isMediaFunctionInUse(id)) {
    return Response.json({ error: "Função em uso em alguma liturgia" }, { status: 409 });
  }
  await prisma.mediaFunction.deleteMany({ where: { id } });
  return Response.json({ ok: true });
}
