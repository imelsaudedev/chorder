import { MEDIA_TASK, SONG_BLOCK, songBlockRef, type ConversationKind } from "@/lib/conversation-kinds";
import { activeMediaTaskIds, conversationPatchSchema, summarizeConversations } from "@/lib/conversations";
import { loadCommentContext } from "@/lib/media-comments-server";
import { getServiceMedia } from "@/lib/service-media";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";

// Central de conversas da liturgia: resumo das conversas dos tipos que a pessoa usa (`lib/conversation-kinds.ts`),
// marcar como lida, resolver e reabrir (cada ação com a permissão do tipo da conversa).

/** Referências que ainda existem, por tipo: conversa de algo removido não aparece (o comentário fica no banco). */
const ACTIVE_REFS: Record<ConversationKind, (serviceId: number) => Promise<Set<string>>> = {
  [MEDIA_TASK]: async (serviceId) => activeMediaTaskIds((await getServiceMedia(serviceId)).data),
  // Blocos das cifras das músicas que estão no plano (música ou bloco removido esconde a conversa).
  [SONG_BLOCK]: async (serviceId) => {
    const service = await prisma.service.findUnique({ where: { id: serviceId }, select: { plan: true } });
    const ids = planArrangementIds(service?.plan);
    if (ids.length === 0) return new Set();
    const units = await prisma.songUnit.findMany({ where: { arrangementId: { in: ids } }, select: { arrangementId: true, uid: true } });
    return new Set(units.map((u) => songBlockRef(u.arrangementId, u.uid)));
  },
};

/** Arranjos (cópias da liturgia) das músicas do plano. */
function planArrangementIds(plan: unknown): number[] {
  const sections = (plan as { sections?: { units?: { arrangementId?: unknown }[] }[] } | null)?.sections;
  const ids = new Set<number>();
  for (const section of Array.isArray(sections) ? sections : []) {
    for (const unit of Array.isArray(section?.units) ? section.units : []) {
      if (typeof unit?.arrangementId === "number") ids.add(unit.arrangementId);
    }
  }
  return [...ids];
}

export async function GET(_request: Request, { params }: { params: Promise<{ slugOrId: string }> }) {
  const ctx = await loadCommentContext((await params).slugOrId);
  if (!ctx.ok) return ctx.response;
  const { serviceId, kinds, viewer } = ctx;
  const [comments, states, reads, active] = await Promise.all([
    prisma.mediaComment.findMany({
      where: { serviceId, kind: { in: kinds } },
      select: { kind: true, taskId: true, body: true, createdAt: true, authorId: true, authorName: true, author: { select: { name: true } } },
    }),
    prisma.conversationState.findMany({
      where: { serviceId, kind: { in: kinds } },
      select: { kind: true, ref: true, resolvedAt: true, resolvedByName: true, resolvedBy: { select: { name: true } } },
    }),
    prisma.conversationRead.findMany({
      where: { serviceId, kind: { in: kinds }, userId: viewer.userId },
      select: { kind: true, ref: true, readAt: true },
    }),
    Promise.all(kinds.map(async (kind) => [kind, await ACTIVE_REFS[kind](serviceId)] as const)),
  ]);
  return Response.json(summarizeConversations({ comments, states, reads, activeRefs: new Map(active), viewerId: viewer.userId }));
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ slugOrId: string }> }) {
  const parsed = conversationPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Dados inválidos" }, { status: 400 });
  const body = parsed.data;
  const { kind } = body;
  const ctx = await loadCommentContext((await params).slugOrId, kind);
  if (!ctx.ok) return ctx.response;
  const { serviceId, viewer } = ctx;

  if (body.action === "read") {
    const readAt = new Date();
    await prisma.$transaction(
      [...new Set(body.refs)].map((ref) =>
        prisma.conversationRead.upsert({
          where: { userId_serviceId_kind_ref: { userId: viewer.userId, serviceId, kind, ref } },
          create: { userId: viewer.userId, serviceId, kind, ref, readAt },
          update: { readAt },
        })
      )
    );
    return new Response(null, { status: 204 });
  }

  const key = { serviceId_kind_ref: { serviceId, kind, ref: body.ref } };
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
      create: { serviceId, kind, ref: body.ref, ...resolved },
      update: resolved,
    });
  } else {
    await prisma.conversationState.updateMany({
      where: { serviceId, kind, ref: body.ref },
      data: { resolvedAt: null, resolvedById: null, resolvedByName: null },
    });
  }
  return new Response(null, { status: 204 });
}
