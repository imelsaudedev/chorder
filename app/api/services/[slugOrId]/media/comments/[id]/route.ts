import { COMMENT_SELECT, loadCommentContext } from "@/lib/media-comments-server";
import { editCommentSchema, toCommentView } from "@/lib/media-comments";
import prisma from "@/prisma/client";
import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ slugOrId: string; id: string }> };

/** O comentário, desta liturgia; null se não existe ou é de outra. */
async function findComment(serviceId: number, id: string) {
  const n = Number(id);
  if (!Number.isInteger(n)) return null;
  return prisma.mediaComment.findFirst({ where: { id: n, serviceId }, select: { id: true, authorId: true } });
}

/** Editar: só quem escreveu. */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { slugOrId, id } = await params;
  const ctx = await loadCommentContext(slugOrId);
  if (!ctx.ok) return ctx.response;
  const comment = await findComment(ctx.serviceId, id);
  if (!comment) return new Response("Not found", { status: 404 });
  if (comment.authorId !== ctx.viewer.userId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = editCommentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const updated = await prisma.mediaComment.update({
    where: { id: comment.id },
    data: { body: parsed.data.body, editedAt: new Date() },
    select: COMMENT_SELECT,
  });
  return Response.json(toCommentView(updated, ctx.viewer));
}

/** Apagar: quem escreveu ou o Admin. */
export async function DELETE(_request: Request, { params }: Params) {
  const { slugOrId, id } = await params;
  const ctx = await loadCommentContext(slugOrId);
  if (!ctx.ok) return ctx.response;
  const comment = await findComment(ctx.serviceId, id);
  if (!comment) return new Response("Not found", { status: 404 });
  if (comment.authorId !== ctx.viewer.userId && !ctx.viewer.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await prisma.mediaComment.delete({ where: { id: comment.id } });
  return new Response(null, { status: 204 });
}
