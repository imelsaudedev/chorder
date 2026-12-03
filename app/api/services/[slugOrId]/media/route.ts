import { getLiveUserAuth } from "@/lib/auth-guard";
import { canEditServiceMedia } from "@/lib/permissions";
import {
  getServiceMedia,
  saveServiceMedia,
  ServiceMediaConflictError,
} from "@/lib/service-media";
import { withPreferredPeople } from "@/lib/media-functions";
import { retrieveService } from "@/prisma/data";
import prisma from "@/prisma/client";
import { serviceMediaPutSchema } from "@/schemas/service-media";
import { NextRequest, NextResponse } from "next/server";

async function loadService(slugOrId: string) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  // A camada de Mídia é só da Mídia e do Admin, para ler e para gravar: o Louvor recebe 403.
  if (!canEditServiceMedia(live.roles)) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) } as const;
  }
  // `retrieveService` já aplica a visibilidade da liturgia (igreja, pessoal, compartilhada).
  const service = await retrieveService(slugOrId, { userId: live.userId, roles: live.roles });
  if (!service) return { error: new Response("Service not found", { status: 404 }) } as const;
  return { live, service } as const;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  const { slugOrId } = await params;
  const loaded = await loadService(slugOrId);
  if ("error" in loaded) return loaded.error;
  const row = await prisma.service.findUnique({
    where: { slug: loaded.service.slug },
    select: { id: true },
  });
  if (!row) return new Response("Service not found", { status: 404 });
  const [media, functions] = await Promise.all([
    getServiceMedia(row.id),
    prisma.mediaFunction.findMany({ orderBy: { order: "asc" } }).then(withPreferredPeople),
  ]);
  // Foto e nome atuais de quem está na equipe (a escala guarda só o id e o nome indicado).
  const ids = [...new Set(media.data.crew.flatMap((m) => (m.userId ? [m.userId] : [])))];
  const users = ids.length
    ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, image: true } })
    : [];
  const people = Object.fromEntries(users.map((u) => [u.id, { name: u.name, image: u.image }]));
  return Response.json({ ...media, functions, people });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  const { slugOrId } = await params;
  const loaded = await loadService(slugOrId);
  if ("error" in loaded) return loaded.error;
  if (!canEditServiceMedia(loaded.live.roles)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = serviceMediaPutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, message }) => ({ path, message }));
    return Response.json({ error: "invalid", issues }, { status: 400 });
  }

  const row = await prisma.service.findUnique({
    where: { slug: loaded.service.slug },
    select: { id: true, plan: true },
  });
  if (!row) return new Response("Service not found", { status: 404 });

  try {
    return Response.json(await saveServiceMedia(row.id, row.plan, parsed.data));
  } catch (error) {
    if (error instanceof ServiceMediaConflictError) {
      return NextResponse.json({ error: "conflict" }, { status: 409 });
    }
    throw error;
  }
}
