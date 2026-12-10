import { COMMENT_SELECT, loadCommentContext } from "@/lib/media-comments-server";
import { conversationKindSchema } from "@/lib/conversation-kinds";
import { newCommentSchema, toCommentView } from "@/lib/media-comments";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";

// Comentários das conversas de uma liturgia, de um tipo (`?kind=`; sem ele, as tarefas da Mídia). Quem usa cada tipo
// está em `lib/conversation-kinds.ts`.

export async function GET(request: Request, { params }: { params: Promise<{ slugOrId: string }> }) {
  const kind = conversationKindSchema.safeParse(new URL(request.url).searchParams.get("kind") ?? undefined);
  if (!kind.success) return Response.json({ error: "Tipo de conversa inválido" }, { status: 400 });
  const ctx = await loadCommentContext((await params).slugOrId, kind.data);
  if (!ctx.ok) return ctx.response;
  const rows = await prisma.mediaComment.findMany({
    where: { serviceId: ctx.serviceId, kind: kind.data },
    orderBy: { createdAt: "asc" },
    select: COMMENT_SELECT,
  });
  return Response.json(rows.map((r) => toCommentView(r, ctx.viewer)));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slugOrId: string }> }) {
  const parsed = newCommentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const { kind, taskId: ref, body } = parsed.data;
  const ctx = await loadCommentContext((await params).slugOrId, kind);
  if (!ctx.ok) return ctx.response;
  // O autor é sempre quem está logado (o nome fica guardado para o caso de a conta ser apagada).
  const me = await prisma.user.findUnique({ where: { id: ctx.viewer.userId }, select: { name: true, email: true } });
  const { serviceId, viewer } = ctx;
  // Comentar reabre a conversa resolvida e conta como leitura de quem escreveu (central de conversas).
  const [created] = await prisma.$transaction([
    prisma.mediaComment.create({
      data: {
        serviceId,
        kind,
        taskId: ref,
        body,
        authorId: viewer.userId,
        authorName: me?.name || me?.email?.split("@")[0] || "Alguém",
      },
      select: COMMENT_SELECT,
    }),
    prisma.conversationState.updateMany({
      where: { serviceId, kind, ref, resolvedAt: { not: null } },
      data: { resolvedAt: null, resolvedById: null, resolvedByName: null },
    }),
    prisma.conversationRead.upsert({
      where: { userId_serviceId_kind_ref: { userId: viewer.userId, serviceId, kind, ref } },
      create: { userId: viewer.userId, serviceId, kind, ref, readAt: new Date() },
      update: { readAt: new Date() },
    }),
  ]);
  return Response.json(toCommentView(created, ctx.viewer), { status: 201 });
}
