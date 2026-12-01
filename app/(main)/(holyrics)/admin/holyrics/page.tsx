export const dynamic = "force-dynamic";

import AccessDeniedView from "@/components/auth/AccessDeniedView";
import AdminBackLink from "@/components/admin/AdminBackLink";
import AdminShell from "@/components/admin/AdminShell";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { getUnseenNewUserIdsForAdmin } from "@/lib/notifications";
import { canAccessAdmin, canUseHolyrics } from "@/lib/permissions";
import prisma from "@/prisma/client";
import HolyricsAdminClient from "./HolyricsAdminClient";

// Fica fora do grupo `admin/` (que é só de Admin) porque a equipe de Mídia também usa.
export default async function AdminHolyricsPage() {
  const live = await getLiveUserAuth();
  if (!live.authenticated || !canUseHolyrics(live.roles)) {
    return <AccessDeniedView />;
  }

  const songs = await prisma.song.findMany({
      where: { isDeleted: false },
      orderBy: { title: "asc" },
      select: {
        slug: true,
        title: true,
        artist: true,
        holyricsId: true,
        arrangements: {
          where: { isServiceArrangement: false, isDeleted: false },
          orderBy: [{ isDefault: "desc" }, { id: "asc" }],
          select: {
            id: true,
            key: true,
            name: true,
            isDefault: true,
            units: {
              orderBy: { order: "asc" },
              select: { content: true, type: true, order: true },
            },
          },
        },
        _count: {
          select: {
            arrangements: { where: { isServiceArrangement: true, isDeleted: false } },
          },
        },
      },
    });

  const songsForClient = songs
    .map((s) => ({
      slug: s.slug,
      title: s.title,
      artist: s.artist,
      holyricsId: s.holyricsId,
      arrangements: s.arrangements.map((a) => ({
        id: a.id,
        key: a.key,
        name: a.name,
        isDefault: a.isDefault,
        units: a.units,
      })),
      usedInServices: s._count.arrangements > 0,
    }))
    // orderBy do Postgres usa colação por byte (acentos vão para o fim); reordena com locale pt-BR
    .sort((a, b) => a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base" }));

  const isAdmin = canAccessAdmin(live.roles);
  const page = (
    <>
      <PageTitleBlock
        title="Integração Holyrics"
        subtitle="Exporte o catálogo de músicas para o Holyrics e envie setlists dos cultos."
        // a Mídia usa esta página mas não tem o Admin: só o Admin volta para ele
        backLink={isAdmin ? <AdminBackLink /> : undefined}
      />
      <Main>
        <div className="max-w-3xl">
          <HolyricsAdminClient songs={songsForClient} />
        </div>
      </Main>
    </>
  );

  // O Admin vê a coluna de seções ao lado; a Mídia (que também usa esta página) não.
  if (!isAdmin) return page;
  const unseen = await getUnseenNewUserIdsForAdmin(live.userId);
  return <AdminShell newUsers={unseen.length}>{page}</AdminShell>;
}
