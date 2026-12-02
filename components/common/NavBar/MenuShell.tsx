"use client";

import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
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
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  if (variant === "bottom") {
    return (
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger className={TRIGGER_CLASS} aria-label={label}>
          {trigger}
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{label}</DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-1 px-4 pb-6">{children(close)}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={TRIGGER_CLASS} aria-label={label}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent side="right" align="end" className="flex w-72 flex-col gap-1 p-2">
        {children(close)}
      </PopoverContent>
    </Popover>
  );
}

export const MENU_ROW_CLASS =
  "flex h-12 w-full items-center gap-3 rounded-md px-2 text-left text-sm cursor-pointer hover:bg-surface-muted";
