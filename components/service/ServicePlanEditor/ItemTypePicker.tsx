"use client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRef, useState } from "react";
import { useServiceProfile } from "./ServiceProfileContext";
import { ServiceUnitTypeValue } from "./unitConfig";
import { useUnitTypes } from "./UnitTypesProvider";

// Seletor do tipo de item ("Adicionar item"). Os tipos vêm do perfil da liturgia
// (9 na igreja, 5 na pessoal) e aparecem numa grade de 3 colunas, na ordem do Admin
// (por padrão, a das famílias da paleta): uma lista de 9 linhas de 44px passava da tela e ganhava rolagem.
//  - a partir de 640px: menu preso ao botão, com a grade (setas do teclado percorrem os tipos);
//  - no celular: gaveta de baixo, com a grade em botões grandes ao alcance do polegar.
// Na gaveta, o tipo escolhido só é aplicado depois que ela termina de fechar: escolher
// abre outra gaveta (a do item), e duas animando juntas brigam pelo estilo do <body>.

const TILE =
  "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg text-center text-sm font-medium leading-tight";

export default function ItemTypePicker({
  children,
  onPick,
  align = "center",
}: {
  /** O botão que abre o seletor. */
  children: React.ReactElement;
  onPick: (type: ServiceUnitTypeValue) => void;
  align?: "start" | "center" | "end";
}) {
  const { itemTypes: profileTypes } = useServiceProfile();
  const unitTypes = useUnitTypes();
  // Os tipos do perfil, na ordem escolhida no Admin (Admin → Tipos de item).
  const itemTypes = unitTypes.sort(profileTypes);
  const isWide = useMediaQuery("(min-width: 640px)");
  const [open, setOpen] = useState(false);
  const pending = useRef<ServiceUnitTypeValue | null>(null);

  if (isWide) {
    return (
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent align={align} aria-label="Tipo do item" className="grid w-auto grid-cols-3 gap-1 p-2">
          {itemTypes.map((type) => {
            const config = unitTypes.config(type)!;
            const Icon = config.icon;
            return (
              <DropdownMenuItem
                key={type}
                onClick={() => onPick(type)}
                className={`${TILE} h-[72px] w-24 px-1 py-2`}
              >
                <Icon className={`!size-6 ${config.color}`} aria-hidden="true" />
                {config.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
      onAnimationEnd={(isOpen) => {
        if (isOpen || !pending.current) return;
        const type = pending.current;
        pending.current = null;
        onPick(type);
      }}
    >
      <DrawerTrigger asChild>{children}</DrawerTrigger>
      <DrawerContent>
        <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerTitle className="text-base">Adicionar item</DrawerTitle>
          <DrawerDescription className="sr-only">Escolha o tipo do item.</DrawerDescription>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {itemTypes.map((type) => {
              const config = unitTypes.config(type)!;
              const Icon = config.icon;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    pending.current = type;
                    setOpen(false);
                  }}
                  className={`${TILE} min-h-20 border border-border bg-background px-1 py-3 transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`}
                >
                  <Icon className={`size-6 ${config.color}`} aria-hidden="true" />
                  {config.label}
                </button>
              );
            })}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
