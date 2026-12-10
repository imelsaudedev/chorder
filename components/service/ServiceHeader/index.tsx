"use client";

import { useViewer } from "@/components/auth/ViewerProvider";
import BackLink from "@/components/common/BackLink";
import Heading from "@/components/common/Heading";
import ServiceMetaLines from "@/components/service/ServiceMetaLines";
import ShareServiceDialog from "@/components/service/ShareServiceDialog";
import { Button } from "@/components/ui/button";
import { useFormattedDate } from "@/hooks/useFormattedDate";
import { sermonPreachers, summarizeSermons } from "@/lib/sermon-summary";
import { serviceProfile } from "@/lib/service-profile";
import { ClientService } from "@/prisma/models";
import { Pencil, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { headerActionClass } from "./headerAction";
import ConversationsButton from "./ConversationsButton";
import HolyricsSetlistButton from "./HolyricsSetlistButton";
import Skeleton from "./Skeleton";

type ServiceHeaderProps = {
  service?: ClientService | null;
};

export default function ServiceHeader({ service }: ServiceHeaderProps) {
  if (!service) return <Skeleton />;
  return <ServiceHeaderContent service={service} />;
}

function ServiceHeaderContent({ service }: { service: ClientService }) {
  const t = useTranslations();
  const { canUseHolyrics } = useViewer();
  const [shareOpen, setShareOpen] = useState(false);
  const date = useFormattedDate(service.date);
  const title = service.title?.trim() || t("Service.noTitle");

  const canShare = service.canManageShareLink === true;
  // O Holyrics é do culto da igreja e só da equipe que o opera.
  const showHolyrics = canUseHolyrics && service.scope !== "PERSONAL";

  return (
    <div className="flex flex-col px-page pt-4 pb-[var(--space-title-bottom)] sm:pt-5">
      {/* Mesma linha de cima das listas (36px), para o título ficar na mesma altura. */}
      <div className="mb-1.5 flex h-9 items-center justify-between gap-2 sm:mb-2">
        <BackLink href="/services" text={t("Messages.services")} />
        <div className="flex items-center gap-1">
          {showHolyrics && <HolyricsSetlistButton service={service} />}
          <ConversationsButton />
          {canShare && (
            <Button
              type="button"
              variant="ghost"
              aria-label={t("ShareService.shareButton")}
              className={headerActionClass}
              onClick={() => setShareOpen(true)}
            >
              <Share2 aria-hidden="true" />
              <span className="hidden sm:inline">{t("ShareService.shareButton")}</span>
            </Button>
          )}
          {service.canEdit !== false && (
            <Button asChild variant="ghost" className={headerActionClass}>
              <Link href={`/services/${service.slug}/edit`} aria-label={t("Messages.edit")}>
                <Pencil aria-hidden="true" />
                <span className="hidden sm:inline">{t("Messages.edit")}</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      <Heading level={1} className="text-balance break-words">
        {title}
      </Heading>
      <div className="mt-3">
        <ServiceMetaLines
          date={date}
          leader={service.worshipLeader}
          leaderPeople={service.leaderPeople}
          hosted={serviceProfile(service.scope).leader === "conduz"}
          preacher={summarizeSermons(service.plan).preacher}
          preacherPeople={
            service.preacherPeople ?? sermonPreachers(service.plan).map((p) => ({ ...p, image: null }))
          }
        />
      </div>

      {canShare && (
        <ShareServiceDialog
          serviceSlug={service.slug}
          allowPeopleShares={service.canManagePeopleShares === true}
          open={shareOpen}
          onOpenChange={setShareOpen}
        />
      )}
    </div>
  );
}
