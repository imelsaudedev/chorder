"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { isTheme, Theme } from "@/lib/theme";
import { LucideIcon, Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "./ThemeProvider";

const OPTIONS: { value: Theme; icon: LucideIcon; labelKey: "themeSystem" | "themeLight" | "themeDark" }[] = [
  { value: "system", icon: Monitor, labelKey: "themeSystem" },
  { value: "light", icon: Sun, labelKey: "themeLight" },
  { value: "dark", icon: Moon, labelKey: "themeDark" },
];

/**
 * Seletor de tema dos menus Conta e Mais: rótulo "Tema" em cima e o seletor segmentado
 * do design system (`ToggleGroup` de escolha única) com Sistema, Claro e Escuro.
 */
export function ThemeOptions() {
  const t = useTranslations("Messages");
  const { theme, setTheme } = useTheme();
  return (
    <div className="flex flex-col gap-1.5">
      <span id="theme-options-label" className="text-xs text-muted-foreground">
        {t("theme")}
      </span>
      <ToggleGroup
        type="single"
        value={theme}
        aria-labelledby="theme-options-label"
        onValueChange={(v) => isTheme(v) && setTheme(v)}
      >
        {OPTIONS.map(({ value, icon: Icon, labelKey }) => (
          <ToggleGroupItem key={value} value={value} className="gap-1.5 px-2 text-xs">
            <Icon size={16} aria-hidden />
            {t(labelKey)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
