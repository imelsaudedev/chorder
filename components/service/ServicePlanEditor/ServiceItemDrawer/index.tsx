"use client";

import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ClientServiceSection, ClientServiceUnit } from "@/prisma/models";
import { useRef } from "react";
import { DrawerState, findUnitByClientId } from "../hooks/usePlanEditor";
import ServiceItemPanel from "../ServiceItemPanel";
import { UnitFormHandle } from "../ServiceItemForms";
import { usePlanMode } from "../planMode";
import SongFlow from "../SongFlow";

type ServiceItemDrawerProps = {
  drawerState: DrawerState;
  sections: ClientServiceSection[];
  onClose: () => void;
  onAddUnit: (sectionIndex: number, unit: Omit<ClientServiceUnit, "order">, index?: number) => void;
  onUpdateUnit: (sectionIndex: number, unitIndex: number, changes: Partial<ClientServiceUnit>) => void;
  onRemoveUnit: (sectionIndex: number, unitIndex: number) => void;
  /** Filtros por tag do seletor de músicas (opcional; sem isso valem só enquanto o seletor estiver aberto). */
  songTagIds?: number[];
  onSongTagIdsChange?: (tagIds: number[]) => void;
};

// Editor de item em drawer: usado no celular e no editor de template. No
// desktop do editor de culto o mesmo conteúdo aparece no painel lateral
// (ver ServicePlanEditor). Música abre em tela cheia; os outros tipos, de
// baixo no celular e pela direita a partir de `sm` (como o ResponsiveModal).
// A gaveta de baixo é alta e fixa: com o teclado aberto sobra o máximo de tela.
export default function ServiceItemDrawer({
  drawerState,
  sections,
  onClose,
  onAddUnit,
  onUpdateUnit,
  onRemoveUnit,
  songTagIds,
  onSongTagIdsChange,
}: ServiceItemDrawerProps) {
  const mode = usePlanMode();
  const formRef = useRef<UnitFormHandle>(null);
  const isWide = useMediaQuery("(min-width: 640px)");

  const found =
    drawerState.type === "edit-unit" ? findUnitByClientId(sections, drawerState.clientId) : null;
  const isAddSong = drawerState.type === "add-song";
  // No template Música é só um espaço: usa o mesmo formulário simples dos outros itens.
  const isSongFlow = mode === "plan" && found?.unit.type === "SONG";
  const isSong = isAddSong || isSongFlow;
  const isOpen = isAddSong || !!found;
  const isNew = drawerState.type === "edit-unit" && !!drawerState.isNew;

  function handleOpenChange(open: boolean) {
    if (open) return;
    // Fechar de verdade (X, escape, clicar fora, arrastar pra baixo) é o
    // único ponto real de "desistir" no drawer — a timeline fica coberta
    // enquanto ele está aberto, então não tem como trocar de item sem
    // passar por aqui primeiro.
    formRef.current?.discardIfBlank();
    onClose();
  }

  return (
    <Drawer
      open={isOpen}
      onOpenChange={handleOpenChange}
      direction={isSong || !isWide ? "bottom" : "right"}
    >
      <DrawerContent
        className={
          isSong
            ? "data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:h-dvh data-[vaul-drawer-direction=bottom]:max-h-dvh data-[vaul-drawer-direction=bottom]:rounded-none"
            : "flex flex-col data-[vaul-drawer-direction=bottom]:h-[calc(100dvh-1.5rem)]"
        }
      >
        {isAddSong && drawerState.type === "add-song" && (
          <SongFlow
            key={`add-${drawerState.sectionIndex}-${drawerState.index ?? "fim"}`}
            variant="drawer"
            tagIds={songTagIds}
            onTagIdsChange={onSongTagIdsChange}
            onAdd={(unit) => onAddUnit(drawerState.sectionIndex, unit, drawerState.index)}
            onUpdate={() => {}}
            onClose={onClose}
          />
        )}
        {found && isSongFlow && found.unit.type === "SONG" && (
          <SongFlow
            key={found.unit.clientId}
            variant="drawer"
            tagIds={songTagIds}
            onTagIdsChange={onSongTagIdsChange}
            unit={found.unit}
            onAdd={() => {}}
            onUpdate={(changes) => onUpdateUnit(found.sectionIndex, found.unitIndex, changes)}
            onClose={onClose}
          />
        )}
        {found && !isSongFlow && (
          <ServiceItemPanel
            ref={formRef}
            key={found.unit.clientId}
            variant="drawer"
            unit={found.unit}
            isNew={isNew}
            onUpdate={(changes) => onUpdateUnit(found.sectionIndex, found.unitIndex, changes)}
            onDiscard={() => onRemoveUnit(found.sectionIndex, found.unitIndex)}
            // o ✕ e o "concluir" também descartam o item novo que ficou em branco
            onClose={() => handleOpenChange(false)}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}
