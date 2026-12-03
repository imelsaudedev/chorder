import { getLiveUserAuth } from "@/lib/auth-guard";
import { canEditServiceMedia } from "@/lib/permissions";
import { saveAvisosFromMedia } from "@/lib/service-avisos";
import { retrieveService } from "@/prisma/data";
import { avisosPatchSchema } from "@/schemas/service-avisos";
import { NextRequest, NextResponse } from "next/server";

/**
 * Edição dos avisos de um item pela aba Mídia. Só Mídia e Admin, e só em liturgia que a pessoa pode editar.
 * Mescla por id sobre o plano atual (nada de trocar o plano inteiro): ver `lib/avisos-merge.ts`.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canEditServiceMedia(live.roles)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { slugOrId } = await params;
  const service = await retrieveService(slugOrId, { userId: live.userId, roles: live.roles });
  if (!service) return new Response("Service not found", { status: 404 });
  if (!service.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = avisosPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, message }) => ({ path, message }));
    return Response.json({ error: "invalid", issues }, { status: 400 });
  }
  const { unitClientId, base, next } = parsed.data;

  const result = await saveAvisosFromMedia(service.slug, unitClientId, base, next);
  if (!result.ok) {
    return result.reason === "not_found"
      ? new Response("Item not found", { status: 404 })
      : NextResponse.json({ error: "conflict" }, { status: 409 });
  }
  return Response.json({ items: result.state.items, durationMin: result.state.durationMin, conflicts: result.conflicts });
}
