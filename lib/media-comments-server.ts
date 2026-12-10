import { getLiveUserAuth } from "@/lib/auth-guard";
import { CONVERSATION_KINDS, usableKinds, type ConversationKind } from "@/lib/conversation-kinds";
import { canAccessAdmin } from "@/lib/permissions";
import { retrieveService } from "@/prisma/data";
import prisma from "@/prisma/client";
import { NextResponse } from "next/server";

/** O que as rotas de comentários selecionam (o autor com nome e foto atuais). */
export const COMMENT_SELECT = {
  id: true,
  kind: true,
  taskId: true,
  body: true,
  createdAt: true,
  editedAt: true,
  authorId: true,
  authorName: true,
  author: { select: { name: true, image: true } },
} as const;

/**
 * Quem pode ver e escrever comentários de uma liturgia: logado, que usa o tipo de conversa pedido (`kind`; sem ele,
 * algum tipo: a central) e que enxerga a liturgia (`retrieveService` aplica a visibilidade). Devolve o id do culto,
 * quem está vendo e os tipos de conversa que essa pessoa usa.
 */
export async function loadCommentContext(slugOrId: string, kind?: ConversationKind) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  const kinds = usableKinds(live.roles);
  if (kind ? !CONVERSATION_KINDS[kind].canUse(live.roles) : kinds.length === 0) {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) } as const;
  }
  const service = await retrieveService(slugOrId, { userId: live.userId, roles: live.roles });
  if (!service) return { ok: false, response: new Response("Service not found", { status: 404 }) } as const;
  const row = await prisma.service.findUnique({ where: { slug: service.slug }, select: { id: true } });
  if (!row) return { ok: false, response: new Response("Service not found", { status: 404 }) } as const;
  return {
    ok: true,
    serviceId: row.id,
    kinds,
    viewer: { userId: live.userId, isAdmin: canAccessAdmin(live.roles) },
  } as const;
}
