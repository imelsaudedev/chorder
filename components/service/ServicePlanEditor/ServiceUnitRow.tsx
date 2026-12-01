"use client";

import { ClientServiceUnit } from "@/prisma/models";
import { GripVertical, Trash2 } from "lucide-react";
import { forwardRef } from "react";
import { UnitTiming } from "./hooks/useServiceTimeline";
import { usePlanMode } from "./planMode";
import { summarizeUnit } from "./unitSummary";
import { UNIT_CONFIG, ServiceUnitTypeValue } from "./unitConfig";
import UnitRowContent from "./UnitRowContent";

type ServiceUnitRowProps = {
  unit: ClientServiceUnit;
  timing?: UnitTiming;
  isActive?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  onUpdate: (changes: Partial<ClientServiceUnit>) => void;
  onRemove: () => void;
  onEditDetails: () => void;
  onKeyboardMove?: (direction: -1 | 1) => void;
  dragHandleRef?: React.RefObject<HTMLDivElement>;
};

const ServiceUnitRow = forwardRef<HTMLDivElement, ServiceUnitRowProps>(
  function ServiceUnitRow(
    {
      unit,
      timing,
      isActive,
      isFirst,
      isLast,
      onRemove,
      onEditDetails,
      onKeyboardMove,
      dragHandleRef,
    },
    ref
  ) {
    const config = UNIT_CONFIG[unit.type as ServiceUnitTypeValue];
    const mode = usePlanMode();
    const summary = summarizeUnit(unit, config?.label ?? unit.type, mode);
    const itemName = summary.title ?? summary.placeholder;

    function handleHandleKeyDown(e: React.KeyboardEvent) {
      if (!onKeyboardMove) return;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        onKeyboardMove(e.key === "ArrowUp" ? -1 : 1);
      }
    }

    return (
      <div
        ref={ref}
        className={`group flex items-stretch rounded-lg border transition-colors ${
          isActive
            ? "border-ring bg-ring/10 ring-1 ring-inset ring-ring"
            : summary.pending
              ? "border-warning-border bg-warning-subtle"
              : "border-border bg-background hover:border-border-strong"
        }`}
      >
        {/* Alça de reordenar — arrastar com o mouse/toque ou usar as setas do teclado */}
        <div
          ref={dragHandleRef}
          role="button"
          tabIndex={0}
          data-unit-handle={unit.clientId}
          aria-label={`Reordenar ${itemName}. Use as setas para cima e para baixo para mover o item.`}
          onKeyDown={handleHandleKeyDown}
          // altura toda para arrastar; o desenho fica no topo, na linha do ícone do tipo
          className="flex w-9 shrink-0 cursor-grab select-none items-start justify-center self-stretch rounded-lg pt-[13px] text-muted-foreground/70 touch-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <GripVertical className="w-5 h-5" />
        </div>

        {/* Corpo: clicar abre a edição */}
        <button
          type="button"
          onClick={onEditDetails}
          className="cursor-pointer flex min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <UnitRowContent
            unit={unit}
            startTime={timing?.startTime}
            isFirst={isFirst}
            isLast={isLast}
            boxed
          />
        </button>

        {/* Remover — sempre visível no toque; com mouse aparece ao passar por cima ou focar */}
        <button
          type="button"
          onClick={onRemove}
          className="cursor-pointer flex h-12 w-10 shrink-0 items-start justify-center self-start rounded-lg pt-[15px] text-muted-foreground transition-opacity hover:text-destructive focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
          aria-label={`Remover ${itemName}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  }
);

export default ServiceUnitRow;
