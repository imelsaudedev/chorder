import { COMMENT_SELECT, loadCommentContext } from "@/lib/media-comments-server";
import { MEDIA_TASK } from "@/lib/conversations";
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
  const { serviceId, viewer } = ctx;
  const ref = parsed.data.taskId;
  // Comentar reabre a conversa resolvida e conta como leitura de quem escreveu (central de conversas).
  const [created] = await prisma.$transaction([
    prisma.mediaComment.create({
      data: {
        serviceId,
        taskId: ref,
        body: parsed.data.body,
        authorId: viewer.userId,
        authorName: me?.name || me?.email?.split("@")[0] || "Alguém",
      },
      select: COMMENT_SELECT,
    }),
    prisma.conversationState.updateMany({
      where: { serviceId, kind: MEDIA_TASK, ref, resolvedAt: { not: null } },
      data: { resolvedAt: null, resolvedById: null, resolvedByName: null },
    }),
    prisma.conversationRead.upsert({
      where: { userId_serviceId_kind_ref: { userId: viewer.userId, serviceId, kind: MEDIA_TASK, ref } },
      create: { userId: viewer.userId, serviceId, kind: MEDIA_TASK, ref, readAt: new Date() },
      update: { readAt: new Date() },
    }),
  ]);
  return Response.json(toCommentView(created, ctx.viewer), { status: 201 });
}
