"use client";

import { ThemeOptions } from "@/components/common/Theme/ThemeOptions";
import { cn } from "@/lib/utils";
import { Ellipsis, MessageCircleHeart } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { MENU_BAND_CLASS, MENU_ROW_CLASS, MENU_SECTION_CLASS, MenuShell, MenuVariant } from "./MenuShell";

/** "Mais" de quem não entrou: Feedback e Tema. */
export default function GuestMenu({ variant }: { variant: MenuVariant }) {
  const t = useTranslations("Messages");
  return (
    <MenuShell
      variant={variant}
      label={t("more")}
      trigger={
        <>
          <Ellipsis size={24} aria-hidden />
          <span className="text-xs">{t("more")}</span>
        </>
      }
    >
      {(close) => (
        <div className={MENU_BAND_CLASS}>
          <div className={MENU_SECTION_CLASS}>
          <Link href="/feedback" onClick={close} className={MENU_ROW_CLASS}>
            <MessageCircleHeart size={20} aria-hidden className="text-muted-foreground" />
            {t("sendFeedback")}
          </Link>
          </div>
          <div className={cn(MENU_SECTION_CLASS, "px-5 py-3")}>
            <ThemeOptions />
          </div>
        </div>
      )}
    </MenuShell>
  );
}
