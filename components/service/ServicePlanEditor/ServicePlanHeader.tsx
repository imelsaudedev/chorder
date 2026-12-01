"use client";

import Text from "@/components/common/Text";
import { headerActionClass } from "@/components/service/ServiceHeader/headerAction";
import ServiceMetaLines from "@/components/service/ServiceMetaLines";
import { Button } from "@/components/ui/button";
import { useFormattedDate } from "@/hooks/useFormattedDate";
import { sermonPreachers, summarizeSermons } from "@/lib/sermon-summary";
import { leadersOf } from "@/lib/service-leaders";
import { serviceProfile } from "@/lib/service-profile";
import { cn } from "@/lib/utils";
import { ClientService } from "@/prisma/models";
import { format } from "date-fns";
import { Lock, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { countPlanProgress } from "./unitSummary";

type ServicePlanHeaderProps = {
  service: ClientService;
  onEdit: () => void;
  /** Uma linha só (título e progresso), usada quando a lista está rolada. */
  compact?: boolean;
};

const MOTION = "duration-200 ease-motion-out motion-reduce:transition-none";

/** Parte que recolhe quando a lista é rolada. Recolhida, fica invisível também para teclado e leitor. */
function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity,visibility]",
        MOTION,
        open ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

// Cabeçalho do modo de edição: o mesmo desenho do da consulta, em fundo tingido (a tela é editável).
// Ao rolar a lista, encolhe para uma linha com título, progresso e "Editar dados".
export default function ServicePlanHeader({ service, onEdit, compact = false }: ServicePlanHeaderProps) {
  const t = useTranslations("Service");
  const tMessages = useTranslations("Messages");
  const day = useFormattedDate(service.date);
  const date = `${day} · ${format(new Date(service.date), "HH:mm")}`;
  const { filled, total } = countPlanProgress(service.plan?.sections ?? []);
  const percent = total > 0 ? Math.round((filled / total) * 100) : 0;
  const isDraft = service.status === "DRAFT";
  const title = service.title?.trim() || t("noTitle");
  // Culto salvo: as pessoas e as fotos vêm de `leaderPeople` (culto antigo, só com o texto, fica sem foto).
  // Culto novo, ainda sem `leaderPeople`: as pessoas escolhidas na gaveta, com as iniciais até salvar.
  const leaderPeople =
    service.leaderPeople ?? leadersOf(service).map((l) => ({ userId: l.userId, name: l.name, image: null }));
  // O pregador vem do item Sermão, ao vivo enquanto se edita; a foto, de quem já veio com o culto.
  const known = [...(service.preacherPeople ?? []), ...(service.leaderPeople ?? [])];
  const preacherPeople = sermonPreachers(service.plan).map((p) => ({
    ...p,
    image: known.find((k) => p.userId && k.userId === p.userId)?.image ?? null,
  }));
  const editLabel = tMessages("editServiceData");

  return (
    <header
      className={cn(
        "flex w-full shrink-0 flex-col justify-center bg-muted/30 px-page transition-[padding]",
        MOTION,
        compact ? "min-h-14 py-2" : "pt-4 pb-4 sm:pt-5 sm:pb-6"
      )}
    >
      <Fold open={!compact}>
        <div className="mb-1.5 flex h-9 items-center justify-between gap-2 sm:mb-2">
          <Text variant="label" className="text-muted-foreground">
            {t("editingPlan")}
          </Text>
          <Button type="button" variant="ghost" aria-label={editLabel} className={cn(headerActionClass, "-mr-2")} onClick={onEdit}>
            <Pencil aria-hidden="true" />
            <span className="hidden sm:inline">{editLabel}</span>
          </Button>
        </div>
      </Fold>

      <div className="flex items-center gap-3">
        {/* Sempre o mesmo h1: ao rolar, só o corpo diminui e o título passa a ocupar uma linha. */}
        <Text
          variant="heading-xl"
          className={cn(
            "min-w-0 flex-1 transition-[font-size]",
            MOTION,
            compact
              ? "truncate text-base leading-snug tracking-tight sm:text-[1.0625rem] lg:text-lg"
              : "text-balance break-words"
          )}
        >
          {title}
        </Text>
        {compact && (
          <div className="flex shrink-0 items-center gap-3">
            {total > 0 && (
              <Text variant="caption" className="whitespace-nowrap">
                {filled} de {total}
              </Text>
            )}
            <Button type="button" variant="ghost" size="icon" aria-label={editLabel} className="-mr-2 hover:bg-muted/30 hover:text-foreground" onClick={onEdit}>
              <Pencil aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      <Fold open={!compact}>
        <div className="pt-1 sm:pt-2">
          <ServiceMetaLines
            date={date}
            leader={service.worshipLeader}
            leaderPeople={leaderPeople}
            hosted={serviceProfile(service.scope).leader === "conduz"}
            preacher={summarizeSermons(service.plan).preacher}
            preacherPeople={preacherPeople}
          />
        </div>
        {(isDraft || total > 0) && (
          <div className="flex flex-wrap items-center gap-3 pt-3">
            {isDraft && (
              <span className="inline-flex h-6 items-center gap-1 rounded-full border border-warning-border bg-warning-bg px-2 text-xs font-medium text-warning-text">
                <Lock className="size-3" aria-hidden="true" />
                {t("privateDraftBadge")}
              </span>
            )}
            {total > 0 && (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-border">
                  <span className="block h-full rounded-full bg-secondary" style={{ width: `${percent}%` }} />
                </span>
                <Text variant="caption" className="whitespace-nowrap text-foreground/80">
                  {filled} de {total} {total === 1 ? "preenchido" : "preenchidos"}
                </Text>
              </span>
            )}
          </div>
        )}
      </Fold>
    </header>
  );
}
