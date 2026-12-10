import { getLiveUserAuth } from "@/lib/auth-guard";
import { isConversationKind } from "@/lib/conversation-kinds";
import { COMMENT_SELECT, loadCommentContext } from "@/lib/media-comments-server";
import { editCommentSchema, toCommentView } from "@/lib/media-comments";
import prisma from "@/prisma/client";
import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ slugOrId: string; id: string }> };

/**
 * O comentário e o contexto de quem pede (com a permissão do tipo da conversa do comentário). Comentário que não
 * existe, de outra liturgia ou de um tipo que este código não conhece: 404.
 */
async function load(slugOrId: string, id: string) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  const n = Number(id);
  const row = Number.isInteger(n)
    ? await prisma.mediaComment.findUnique({ where: { id: n }, select: { id: true, serviceId: true, kind: true, authorId: true } })
    : null;
  if (!row || !isConversationKind(row.kind)) return { ok: false, response: new Response("Not found", { status: 404 }) } as const;
  const ctx = await loadCommentContext(slugOrId, row.kind);
  if (!ctx.ok) return ctx;
  if (row.serviceId !== ctx.serviceId) return { ok: false, response: new Response("Not found", { status: 404 }) } as const;
  return { ok: true, ctx, comment: row } as const;
}

/** Editar: só quem escreveu. */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { slugOrId, id } = await params;
  const found = await load(slugOrId, id);
  if (!found.ok) return found.response;
  const { ctx, comment } = found;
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
  const found = await load(slugOrId, id);
  if (!found.ok) return found.response;
  const { ctx, comment } = found;
  if (comment.authorId !== ctx.viewer.userId && !ctx.viewer.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await prisma.mediaComment.delete({ where: { id: comment.id } });
  return new Response(null, { status: 204 });
}
