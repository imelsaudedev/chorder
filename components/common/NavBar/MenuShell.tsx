"use client";

import { Drawer, DrawerClose, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useState } from "react";

export type MenuVariant = "sidebar" | "bottom";

type MenuShellProps = {
  variant: MenuVariant;
  label: string;
  /** Conteúdo do botão da barra (ícone + rótulo). */
  trigger: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
};

const TRIGGER_CLASS =
  "relative flex min-w-12 flex-col items-center text-sm text-muted-foreground cursor-pointer";

/** Gaveta de baixo no celular, balão ao lado da barra lateral no desktop. */
export function MenuShell({ variant, label, trigger, children }: MenuShellProps) {
  const t = useTranslations("Messages");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  if (variant === "bottom") {
    return (
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger className={TRIGGER_CLASS} aria-label={label}>
          {trigger}
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader className="flex-row items-center justify-between gap-2 py-2 pl-5 pr-2 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
            <DrawerTitle>{label}</DrawerTitle>
            <DrawerClose
              aria-label={t("close")}
              className="flex size-11 items-center justify-center rounded-md text-muted-foreground cursor-pointer hover:bg-surface-muted"
            >
              <X size={20} aria-hidden />
            </DrawerClose>
          </DrawerHeader>
          <div className="flex flex-col pb-4">{children(close)}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={TRIGGER_CLASS} aria-label={label}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent side="right" align="end" sideOffset={20} className="flex w-72 flex-col overflow-hidden p-0">
        {children(close)}
      </PopoverContent>
    </Popover>
  );
}

export const MENU_ROW_CLASS =
  "flex h-12 w-full items-center gap-3 rounded-md px-2 text-left text-sm cursor-pointer hover:bg-surface-muted sm:h-10";

/**
 * Faixa do meio do menu: fundo `surface-subtle` de ponta a ponta, com linha inteira no topo e
 * no fim; entre as seções do meio não há linha (`MENU_SECTION_CLASS`). A identidade e o "Sair" ficam fora, no fundo branco.
 */
export const MENU_BAND_CLASS = "flex flex-col border-y border-border bg-surface-subtle";

/** Seção dentro da faixa (ou do fundo branco): mesmo respiro em todas; o texto fica a 20px da borda. */
export const MENU_SECTION_CLASS = "flex flex-col gap-1 px-3 py-2";
