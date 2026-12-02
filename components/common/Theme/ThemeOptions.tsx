"use client";

import { isTheme, Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { LucideIcon, Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "./ThemeProvider";

const OPTIONS: { value: Theme; icon: LucideIcon; labelKey: "themeSystem" | "themeLight" | "themeDark" }[] = [
  { value: "system", icon: Monitor, labelKey: "themeSystem" },
  { value: "light", icon: Sun, labelKey: "themeLight" },
  { value: "dark", icon: Moon, labelKey: "themeDark" },
];

/** Três opções de tema (Sistema, Claro, Escuro) lado a lado, para dentro dos menus Conta e Mais. */
export function ThemeOptions() {
  const t = useTranslations("Messages");
  const { theme, setTheme } = useTheme();
  return (
    <div role="group" aria-label={t("theme")} className="grid grid-cols-3 gap-1.5">
      {OPTIONS.map(({ value, icon: Icon, labelKey }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => isTheme(value) && setTheme(value)}
          className={cn(
            "flex h-12 flex-col items-center justify-center gap-0.5 rounded-md border text-xs cursor-pointer",
            theme === value
              ? "border-secondary bg-secondary/10 text-secondary font-semibold"
              : "border-border text-muted-foreground hover:bg-surface-muted"
          )}
        >
          <Icon size={18} aria-hidden />
          {t(labelKey)}
        </button>
      ))}
    </div>
  );
}
