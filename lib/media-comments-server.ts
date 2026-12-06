import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin, canEditServiceMedia } from "@/lib/permissions";
import { retrieveService } from "@/prisma/data";
import prisma from "@/prisma/client";
import { NextResponse } from "next/server";

/** O que as rotas de comentários selecionam (o autor com nome e foto atuais). */
export const COMMENT_SELECT = {
  id: true,
  taskId: true,
  body: true,
  createdAt: true,
  editedAt: true,
  authorId: true,
  authorName: true,
  author: { select: { name: true, image: true } },
} as const;

/**
 * Quem pode ver e escrever comentários de uma liturgia: logado, Mídia ou Admin (como a aba Mídia), e que enxerga
 * a liturgia (`retrieveService` aplica a visibilidade). Devolve o id do culto e quem está vendo.
 */
export async function loadCommentContext(slugOrId: string) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  if (!canEditServiceMedia(live.roles)) {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) } as const;
  }
  const service = await retrieveService(slugOrId, { userId: live.userId, roles: live.roles });
  if (!service) return { ok: false, response: new Response("Service not found", { status: 404 }) } as const;
  const row = await prisma.service.findUnique({ where: { slug: service.slug }, select: { id: true } });
  if (!row) return { ok: false, response: new Response("Service not found", { status: 404 }) } as const;
  return { ok: true, serviceId: row.id, viewer: { userId: live.userId, isAdmin: canAccessAdmin(live.roles) } } as const;
}
