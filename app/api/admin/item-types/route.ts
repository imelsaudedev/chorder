import { requireAdmin } from "@/lib/auth-guard";
import { itemTypeSettingsInputSchema, rowsToSave } from "@/lib/item-type-settings";
import { getItemTypeSettings, ITEM_TYPE_SETTINGS_TAG } from "@/lib/item-type-settings-server";
import prisma from "@/prisma/client";
import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";

// Admin → Tipos de item: nome, tom da cor e ordem. Não cria nem remove tipos (a lista
// tem de trazer todos, uma vez cada). Grava a lista inteira de uma vez.

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;
  return Response.json(await getItemTypeSettings());
}

export async function PUT(request: NextRequest) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const parsed = itemTypeSettingsInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }

  const rows = rowsToSave(parsed.data);
  await prisma.$transaction(
    rows.map((row) =>
      prisma.serviceItemTypeSetting.upsert({
        where: { type: row.type },
        create: row,
        update: { label: row.label, hue: row.hue, order: row.order },
      })
    )
  );
  // Todas as páginas passam a ler os ajustes novos (o layout lê com cache).
  revalidateTag(ITEM_TYPE_SETTINGS_TAG);
  return Response.json(await getItemTypeSettings());
}
