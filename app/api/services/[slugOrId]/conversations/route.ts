import { conversationPatchSchema, MEDIA_TASK, activeMediaTaskIds, summarizeConversations } from "@/lib/conversations";
import { loadCommentContext } from "@/lib/media-comments-server";
import { getServiceMedia } from "@/lib/service-media";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";

// Central de conversas da liturgia (só Mídia e Admin, como os comentários): resumo para quem está vendo, marcar
// como lida, resolver e reabrir.

export async function GET(_request: Request, { params }: { params: Promise<{ slugOrId: string }> }) {
  const ctx = await loadCommentContext((await params).slugOrId);
  if (!ctx.ok) return ctx.response;
  const [comments, states, reads, media] = await Promise.all([
    prisma.mediaComment.findMany({
      where: { serviceId: ctx.serviceId },
      select: { taskId: true, body: true, createdAt: true, authorId: true, authorName: true, author: { select: { name: true } } },
    }),
    prisma.conversationState.findMany({
      where: { serviceId: ctx.serviceId, kind: MEDIA_TASK },
      select: { ref: true, resolvedAt: true, resolvedByName: true, resolvedBy: { select: { name: true } } },
    }),
    prisma.conversationRead.findMany({
      where: { serviceId: ctx.serviceId, kind: MEDIA_TASK, userId: ctx.viewer.userId },
      select: { ref: true, readAt: true },
    }),
    getServiceMedia(ctx.serviceId),
  ]);
  return Response.json(
    summarizeConversations({ comments, states, reads, activeRefs: activeMediaTaskIds(media.data), viewerId: ctx.viewer.userId })
  );
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ slugOrId: string }> }) {
  const ctx = await loadCommentContext((await params).slugOrId);
  if (!ctx.ok) return ctx.response;
  const parsed = conversationPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Dados inválidos" }, { status: 400 });
  const { serviceId, viewer } = ctx;
  const body = parsed.data;

  if (body.action === "read") {
    const readAt = new Date();
    await prisma.$transaction(
      [...new Set(body.refs)].map((ref) =>
        prisma.conversationRead.upsert({
          where: { userId_serviceId_kind_ref: { userId: viewer.userId, serviceId, kind: MEDIA_TASK, ref } },
          create: { userId: viewer.userId, serviceId, kind: MEDIA_TASK, ref, readAt },
          update: { readAt },
        })
      )
    );
    return new Response(null, { status: 204 });
  }

  const key = { serviceId_kind_ref: { serviceId, kind: MEDIA_TASK, ref: body.ref } };
  if (body.action === "resolve") {
    // Quem resolveu vem do login (o nome fica guardado para o caso de a conta ser apagada).
    const me = await prisma.user.findUnique({ where: { id: viewer.userId }, select: { name: true, email: true } });
    const resolved = {
      resolvedAt: new Date(),
      resolvedById: viewer.userId,
      resolvedByName: me?.name || me?.email?.split("@")[0] || "Alguém",
    };
    await prisma.conversationState.upsert({
      where: key,
      create: { serviceId, kind: MEDIA_TASK, ref: body.ref, ...resolved },
      update: resolved,
    });
  } else {
    await prisma.conversationState.updateMany({
      where: { serviceId, kind: MEDIA_TASK, ref: body.ref },
      data: { resolvedAt: null, resolvedById: null, resolvedByName: null },
    });
  }
  return new Response(null, { status: 204 });
}
