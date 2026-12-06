import { COMMENT_SELECT, loadCommentContext } from "@/lib/media-comments-server";
import { newCommentSchema, toCommentView } from "@/lib/media-comments";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";

// Comentários das tarefas da aba Mídia de uma liturgia (só Mídia e Admin).

export async function GET(_request: Request, { params }: { params: Promise<{ slugOrId: string }> }) {
  const ctx = await loadCommentContext((await params).slugOrId);
  if (!ctx.ok) return ctx.response;
  const rows = await prisma.mediaComment.findMany({
    where: { serviceId: ctx.serviceId },
    orderBy: { createdAt: "asc" },
    select: COMMENT_SELECT,
  });
  return Response.json(rows.map((r) => toCommentView(r, ctx.viewer)));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slugOrId: string }> }) {
  const ctx = await loadCommentContext((await params).slugOrId);
  if (!ctx.ok) return ctx.response;
  const parsed = newCommentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  // O autor é sempre quem está logado (o nome fica guardado para o caso de a conta ser apagada).
  const me = await prisma.user.findUnique({ where: { id: ctx.viewer.userId }, select: { name: true, email: true } });
  const created = await prisma.mediaComment.create({
    data: {
      serviceId: ctx.serviceId,
      taskId: parsed.data.taskId,
      body: parsed.data.body,
      authorId: ctx.viewer.userId,
      authorName: me?.name || me?.email?.split("@")[0] || "Alguém",
    },
    select: COMMENT_SELECT,
  });
  return Response.json(toCommentView(created, ctx.viewer), { status: 201 });
}
