"use client";

import { ClientServiceSection, ClientServiceUnit } from "@/prisma/models";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useServiceProfile } from "./ServiceProfileContext";
import { UNIT_CONFIG, ServiceUnitTypeValue } from "./unitConfig";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, GripVertical, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import { usePointerSort } from "@/hooks/usePointerSort";
import { formatTime, SectionTiming } from "./hooks/useServiceTimeline";
import { DrawerState } from "./hooks/usePlanEditor";
import SectionDialog from "./SectionDialog";
import ServiceUnitRow from "./ServiceUnitRow";
import { usePlanMode } from "./planMode";
import { summarizeUnit } from "./unitSummary";

function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export type AdjacentSections = {
  prev?: { label: string; unitCount: number };
  next?: { label: string };
};

type ServiceSectionBlockProps = {
  section: ClientServiceSection;
  sectionIndex: number;
  timing?: SectionTiming;
  adjacent: AdjacentSections;
  dragHandleRef?: React.RefObject<HTMLDivElement>;
  activeClientId?: string;
  onSectionHandleKeyDown?: (e: React.KeyboardEvent) => void;
  /** Mover a seção pelo menu; ausente nas pontas. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onAnnounce: (message: string) => void;
  onUpdateSection: (changes: Partial<ClientServiceSection>) => void;
  onRemoveSection: () => void;
  onAddUnit: (sectionIndex: number, unit: Omit<ClientServiceUnit, "order">, index?: number) => void;
  onUpdateUnit: (unitIndex: number, changes: Partial<ClientServiceUnit>) => void;
  onRemoveUnit: (unitIndex: number) => void;
  onMoveUnit: (fromSection: number, fromIndex: number, toSection: number, toIndex: number) => void;
  onOpenDrawer: (state: DrawerState) => void;
};

// Unidade em branco pra qualquer tipo que não seja música — o item já entra
// na timeline vazio (esqueleto) e abre pra edição na sequência, unificando
// os fluxos de adicionar e editar.
function buildBlankUnit(type: ServiceUnitTypeValue): Omit<ClientServiceUnit, "order"> {
  return {
    clientId: crypto.randomUUID(),
    type,
    arrangementId: null,
    semitoneTranspose: null,
    durationMin: type === "SONG" ? 5 : null,
    label: null,
    metadata: null,
  };
}

export default function ServiceSectionBlock({
  section,
  sectionIndex,
  timing,
  adjacent,
  dragHandleRef,
  activeClientId,
  onSectionHandleKeyDown,
  onMoveUp,
  onMoveDown,
  onAnnounce,
  onUpdateSection,
  onRemoveSection,
  onAddUnit,
  onUpdateUnit,
  onRemoveUnit,
  onMoveUnit,
  onOpenDrawer,
}: ServiceSectionBlockProps) {
  const units = section.units ?? [];
  const [editOpen, setEditOpen] = useState(false);
  // Item sob o mouse: o botão de inserção logo depois dele é revelado.
  const [hoveredUnit, setHoveredUnit] = useState<number | null>(null);

  const mode = usePlanMode();
  // Cria um item em branco do tipo escolhido (ou abre o fluxo de música) na posição
  // `index` da seção; sem `index`, no fim.
  function addItem(type: ServiceUnitTypeValue, index?: number) {
    // No template Música é só um espaço (com título opcional e duração), sem escolher música.
    if (type === "SONG" && mode === "plan") {
      onOpenDrawer({ type: "add-song", sectionIndex, index });
      return;
    }
    const unit = buildBlankUnit(type);
    onAddUnit(sectionIndex, unit, index);
    onOpenDrawer({ type: "edit-unit", clientId: unit.clientId, isNew: true });
  }
  const pendingCount = units.filter((u) => summarizeUnit(u, "", mode).pending).length;
  const totalLabel = timing
    ? [
        formatTime(timing.startTime),
        formatDuration(Math.round((timing.endTime.getTime() - timing.startTime.getTime()) / 60000)),
      ].join(" · ")
    : null;

  return (
    <div>
      {/* Cabeçalho da seção: mesmas fontes da leitura, total abaixo do nome */}
      <div className="mb-2 flex items-center px-px">
        {/* Alça da seção, na mesma coluna das alças dos itens */}
        <div
          ref={dragHandleRef}
          role="button"
          tabIndex={0}
          data-section-handle={section.id}
          aria-label={`Reordenar a seção ${section.label || "sem nome"}. Use as setas para cima e para baixo para mover a seção.`}
          onKeyDown={onSectionHandleKeyDown}
          className="grid h-11 w-9 shrink-0 cursor-grab place-items-center rounded-lg text-muted-foreground touch-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <GripVertical className="w-5 h-5" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start">
          {/* Nome da seção (edição rápida) */}
          <Input
            type="text"
            value={section.label}
            onChange={(e) => onUpdateSection({ label: e.target.value })}
            aria-label="Nome da seção"
            className="h-7 w-auto min-w-24 max-w-full border-transparent bg-transparent px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground shadow-none [field-sizing:content] hover:border-input placeholder:text-muted-foreground md:text-xs"
            placeholder="Nome da seção"
          />
          {(totalLabel || pendingCount > 0) && (
            <span className="px-[5px] text-xs text-muted-foreground tabular-nums">
              {totalLabel}
              {pendingCount > 0 && (
                <span className="font-semibold text-warning-text">
                  {totalLabel ? " · " : ""}
                  {pendingCount} {pendingCount === 1 ? "pendente" : "pendentes"}
                </span>
              )}
            </span>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Opções da seção ${section.label || "sem nome"}`}
              // margem negativa: alinha os três pontos à borda direita dos cartões
              className="-mr-3 cursor-pointer flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem className="min-h-11 cursor-pointer" onClick={() => setEditOpen(true)}>
              <Pencil className="w-4 h-4" />
              Editar seção
            </DropdownMenuItem>
            {onMoveUp && (
              <DropdownMenuItem className="min-h-11 cursor-pointer" onClick={onMoveUp}>
                <ArrowUp className="w-4 h-4" />
                Mover para cima
              </DropdownMenuItem>
            )}
            {onMoveDown && (
              <DropdownMenuItem className="min-h-11 cursor-pointer" onClick={onMoveDown}>
                <ArrowDown className="w-4 h-4" />
                Mover para baixo
              </DropdownMenuItem>
            )}
            {/* Só dá para apagar a seção vazia */}
            {units.length === 0 && (
              <DropdownMenuItem
                variant="destructive"
                className="min-h-11 cursor-pointer"
                onClick={onRemoveSection}
              >
                <Trash2 className="w-4 h-4" />
                Apagar seção
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Units — com um ⊕ sobre o fio da linha do tempo entre os itens, para inserir
          no meio sem precisar adicionar no fim e arrastar */}
      <div className="flex flex-col">
        {units.map((unit, unitIndex) => {
          const unitSummary = summarizeUnit(
            unit,
            UNIT_CONFIG[unit.type as ServiceUnitTypeValue]?.label ?? unit.type,
            mode
          );
          const unitName = unitSummary.title ?? unitSummary.placeholder;
          return (
            <Fragment key={unit.clientId}>
              <InsertSlot
                revealed={hoveredUnit === unitIndex - 1}
                onHoverChange={(hover) =>
                  setHoveredUnit((h) => (hover ? unitIndex - 1 : h === unitIndex - 1 ? null : h))
                }
                label={
                  unitIndex === 0
                    ? "Inserir item no início da seção"
                    : `Inserir item antes de ${unitName}`
                }
                onPick={(type) => addItem(type, unitIndex)}
              />
              <div
                onMouseEnter={() => setHoveredUnit(unitIndex)}
                onMouseLeave={() => setHoveredUnit((h) => (h === unitIndex ? null : h))}
              >
              <SortableUnitRow
                unit={unit}
                sectionIndex={sectionIndex}
                unitIndex={unitIndex}
                unitCount={units.length}
                adjacent={adjacent}
                timing={timing?.units[unitIndex]}
                isActive={unit.clientId === activeClientId}
                onUpdate={(changes) => onUpdateUnit(unitIndex, changes)}
                onRemove={() => onRemoveUnit(unitIndex)}
                onEditDetails={() =>
                  onOpenDrawer({ type: "edit-unit", clientId: unit.clientId })
                }
                onMoveUnit={onMoveUnit}
                onAnnounce={onAnnounce}
              />
              </div>
            </Fragment>
          );
        })}
      </div>

      {/* Adicionar item no fim da seção, na largura dos cartões */}
      <div className="mt-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="cursor-pointer flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-background text-sm font-medium text-secondary transition-colors hover:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring"
            >
              <Plus className="w-4 h-4" />
              Adicionar item
            </button>
          </DropdownMenuTrigger>
          <ItemTypeMenuContent align="center" onPick={(type) => addItem(type)} />
        </DropdownMenu>
      </div>

      <SectionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        section={section}
        onSubmit={({ label, type }) => onUpdateSection({ label, type })}
      />
    </div>
  );
}

// --- Sortable unit row with DnD ---

type SortableUnitRowProps = {
  unit: ClientServiceUnit;
  sectionIndex: number;
  unitIndex: number;
  unitCount: number;
  adjacent: AdjacentSections;
  timing?: SectionTiming["units"][number];
  isActive?: boolean;
  onUpdate: (changes: Partial<ClientServiceUnit>) => void;
  onRemove: () => void;
  onEditDetails: () => void;
  onMoveUnit: (fromSection: number, fromIndex: number, toSection: number, toIndex: number) => void;
  onAnnounce: (message: string) => void;
};

function SortableUnitRow({
  unit,
  sectionIndex,
  unitIndex,
  unitCount,
  adjacent,
  timing,
  isActive,
  onUpdate,
  onRemove,
  onEditDetails,
  onMoveUnit,
  onAnnounce,
}: SortableUnitRowProps) {
  const mode = usePlanMode();
  const rowRef = useRef<HTMLDivElement>(null);
  const dragHandleRef = useRef<HTMLDivElement>(null) as React.RefObject<HTMLDivElement>;
  usePointerSort({
    kind: "unit",
    itemRef: rowRef,
    handleRef: dragHandleRef,
    onMove: (from, to) => onMoveUnit(from.list, from.index, to.list, to.index),
  });

  // Reordenar pelo teclado: dentro da seção, e passando para a seção vizinha nas pontas.
  function handleKeyboardMove(direction: -1 | 1) {
    const config = UNIT_CONFIG[unit.type as ServiceUnitTypeValue];
    const summary = summarizeUnit(unit, config?.label ?? unit.type, mode);
    const name = summary.title ?? summary.placeholder;

    if (direction === -1) {
      if (unitIndex > 0) {
        onMoveUnit(sectionIndex, unitIndex, sectionIndex, unitIndex - 1);
        onAnnounce(`${name}: posição ${unitIndex} de ${unitCount}.`);
      } else if (adjacent.prev) {
        onMoveUnit(sectionIndex, unitIndex, sectionIndex - 1, adjacent.prev.unitCount);
        onAnnounce(`${name} movido para a seção ${adjacent.prev.label || "sem nome"}.`);
      } else {
        return;
      }
    } else {
      if (unitIndex < unitCount - 1) {
        onMoveUnit(sectionIndex, unitIndex, sectionIndex, unitIndex + 1);
        onAnnounce(`${name}: posição ${unitIndex + 2} de ${unitCount}.`);
      } else if (adjacent.next) {
        onMoveUnit(sectionIndex, unitIndex, sectionIndex + 1, 0);
        onAnnounce(`${name} movido para a seção ${adjacent.next.label || "sem nome"}.`);
      } else {
        return;
      }
    }

    // A linha pode ser remontada ao trocar de seção; devolve o foco para a alça.
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-unit-handle="${unit.clientId}"]`)
        ?.focus();
    });
  }

  return (
    <div ref={rowRef} className="relative" data-unit-id={unit.clientId} data-sort-item="unit">
      <ServiceUnitRow
        unit={unit}
        timing={timing}
        isActive={isActive}
        isFirst={unitIndex === 0}
        isLast={unitIndex === unitCount - 1}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onEditDetails={onEditDetails}
        onKeyboardMove={handleKeyboardMove}
        dragHandleRef={dragHandleRef}
      />
    </div>
  );
}

// --- Inserir no meio ---

// Menu com os tipos de item (usado pelo "Adicionar item" do fim e pelo do vão).
function ItemTypeMenuContent({
  onPick,
  align = "start",
}: {
  onPick: (type: ServiceUnitTypeValue) => void;
  align?: "start" | "center" | "end";
}) {
  const { itemTypes } = useServiceProfile();
  return (
    <DropdownMenuContent align={align} className="w-48">
      {itemTypes.map((type) => {
        const config = UNIT_CONFIG[type];
        const Icon = config.icon;
        return (
          <DropdownMenuItem key={type} className="min-h-11 cursor-pointer" onClick={() => onPick(type)}>
            <Icon className={`w-4 h-4 ${config.color}`} />
            {config.label}
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuContent>
  );
}

// Vão entre dois cartões (8px). Com mouse, "Adicionar item" aparece ao chegar perto
// dele (ou ao focar com o teclado). No toque não há nada no vão: adiciona-se no fim e
// arrasta-se para o lugar.
function InsertSlot({
  label,
  revealed = false,
  onHoverChange,
  onPick,
}: {
  label: string;
  // Item vizinho sob o mouse: mostra o ⊕ maior e em destaque.
  revealed?: boolean;
  onHoverChange?: (hover: boolean) => void;
  onPick: (type: ServiceUnitTypeValue) => void;
}) {
  return (
    <div className="relative z-[2] h-2">
      {/* Mini-botão outline centralizado, revelado ao passar sobre o item vizinho (ou
          sobre o próprio botão). A faixa em volta ignora o mouse para não bloquear o
          clique nos itens. */}
      <div className="pointer-events-none absolute inset-x-0 -top-2.5 flex h-7 justify-center [@media(hover:none)]:hidden">
        <div
          data-revealed={revealed || undefined}
          onMouseEnter={() => onHoverChange?.(true)}
          onMouseLeave={() => onHoverChange?.(false)}
          className="group/slot pointer-events-auto"
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                aria-label={label}
                className="h-7 gap-1 rounded-md px-2.5 text-xs opacity-0 transition-opacity group-data-[revealed]/slot:opacity-100 group-hover/slot:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
              >
                <Plus className="size-3.5" />
                Adicionar item
              </Button>
            </DropdownMenuTrigger>
            <ItemTypeMenuContent align="center" onPick={onPick} />
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
