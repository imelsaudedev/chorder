"use client";

import { ThemeOptions } from "@/components/common/Theme/ThemeOptions";
import { Ellipsis, MessageCircleHeart } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { MENU_ROW_CLASS, MenuShell, MenuVariant } from "./MenuShell";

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
        <>
          <Link href="/feedback" onClick={close} className={MENU_ROW_CLASS}>
            <MessageCircleHeart size={20} aria-hidden className="text-muted-foreground" />
            {t("sendFeedback")}
          </Link>
          <div className="px-2 pt-2">
            <ThemeOptions />
          </div>
        </>
      )}
    </MenuShell>
  );
}
