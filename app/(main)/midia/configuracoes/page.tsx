export const dynamic = "force-dynamic";

import AccessDeniedView from "@/components/auth/AccessDeniedView";
import BackLink from "@/components/common/BackLink";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import MediaFunctionsClient from "@/components/media/MediaFunctionsClient";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { canEditServiceMedia, canUseHolyrics } from "@/lib/permissions";
import { withPreferredPeople } from "@/lib/media-functions";
import prisma from "@/prisma/client";
import { ChevronRight, MonitorPlay } from "lucide-react";
import { redirect } from "next/navigation";
import Link from "next/link";

// Fora de `admin/` (só de Admin): é da equipe de Mídia, que gerencia aqui o que é dela.
// `?from=/services/<slug>`: volta para a liturgia de onde a pessoa veio (só caminhos de liturgia).
const FROM_SERVICE = /^\/services\/[A-Za-z0-9_-]+$/;

export default async function MediaSettingsPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const back = from && FROM_SERVICE.test(from) ? { href: from, text: "Liturgia" } : { href: "/services", text: "Liturgias" };
  const live = await getLiveUserAuth();
  if (!live.authenticated) redirect("/login?callbackUrl=%2Fmidia%2Fconfiguracoes");
  if (!canEditServiceMedia(live.roles)) return <AccessDeniedView />;

  const functions = await withPreferredPeople(await prisma.mediaFunction.findMany({ orderBy: { order: "asc" } }));

  return (
    <>
      <PageTitleBlock title="Configurações da mídia" backLink={<BackLink href={back.href} text={back.text} />} />
      <Main>
        <div className="flex max-w-2xl flex-col gap-10">
          <section aria-labelledby="media-functions-title" className="flex flex-col gap-3">
            <h2 id="media-functions-title" className="font-display text-xl font-semibold leading-snug">
              Funções
            </h2>
            <MediaFunctionsClient initialFunctions={functions} />
          </section>

          {canUseHolyrics(live.roles) && (
            <section aria-labelledby="media-holyrics-title" className="flex flex-col gap-3">
              <h2 id="media-holyrics-title" className="font-display text-xl font-semibold leading-snug">
                Integrações
              </h2>
              <Link
                href="/admin/holyrics"
                className="flex items-center gap-3 rounded-lg border bg-card px-3 py-3 transition-colors hover:bg-surface-subtle"
              >
                <MonitorPlay className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium">Holyrics</span>
                  <span className="text-sm text-muted-foreground">Vincular músicas ao programa de projeção</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </section>
          )}
        </div>
      </Main>
    </>
  );
}
