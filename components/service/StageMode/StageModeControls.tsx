"use client";

import IncreaseDecreaseButtonSet from "@/components/common/IncreaseDecreaseButtonSet";
import Text from "@/components/common/Text";
import { Mode } from "@/components/config/config";
import ColumnButtons from "@/components/config/ColumnButtons";
import KeyButtonSet from "@/components/config/KeyButtonSet";
import ModeButtonSet from "@/components/config/ModeButtonSet";
import ServiceKeyNotice from "@/components/config/KeySelectorButton/ServiceKeyNotice";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Minus,
  MoveVertical,
  Pause,
  Play,
  Plus,
  Rows2,
  Rows3,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAfterSlide } from "@/hooks/useAfterSlide";
import { Dispatch, ReactNode, SetStateAction } from "react";
import { OVERVIEW_FONT_MIN, OverviewFit, OverviewSettings } from "./StageOverview";
import { formatScrollSpeedMultiplier, SCROLL_SPEED_MULTIPLIERS } from "./useAutoScroll";
import { useClock } from "./useClock";

export const FONT_MIN = 16;
export const FONT_MAX = 40;
const FONT_STEP = 2;

/**
 * Altura de reserva do cabeçalho no celular (paddings + título 40px + mapa 36px) — o valor de
 * verdade é medido (ResizeObserver) em StageMode, porque no desktop o cabeçalho é uma linha só.
 */
export const TOP_BAR_HEIGHT_PX = 90;
export const TOP_BAR_ID = "stage-top-bar";

export type StageLayoutMode = "scroll" | "overview";

/** O que o Palco mostra: só o roteiro (sem cifras), só as cifras, ou os dois. */
export type StageView = "roteiro" | "cifras" | "tudo";

const VIEW_OPTIONS: { value: StageView; label: string }[] = [
  { value: "roteiro", label: "Roteiro" },
  { value: "cifras", label: "Cifras" },
  { value: "tudo", label: "Tudo" },
];

/** Só existe na visão geral. */
export type StageOverviewControls = {
  /** Tela de música (os ajustes valem pra música); em tela de itens do roteiro ficam desabilitados. */
  editable: boolean;
  settings: OverviewSettings;
  fit: OverviewFit | null;
  onChange: (patch: Partial<OverviewSettings>) => void;
  /** "3/9" — posição da tela entre as telas. */
  position: string;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
};

type StageModeControlsProps = {
  /** "3/5" — posição da música; nulo quando um item do roteiro está na tela. */
  indexLabel: string | null;
  /** Título da música atual, ou "Tipo · rótulo" do item do roteiro na tela. */
  title: string;
  /** Segunda linha do cabeçalho (celular) / direita (tablet): mapa da música ou responsável · duração do item. */
  map: ReactNode;
  layoutMode: StageLayoutMode;
  onLayoutModeChange: (mode: StageLayoutMode) => void;
  overview?: StageOverviewControls;
  originalKey: string;
  transpose: number;
  setTranspose: Dispatch<SetStateAction<number>>;
  /** Tom decidido para o culto (semitons): quando o deste aparelho é outro, avisa e oferece voltar. */
  cultoTranspose?: number;
  /** Cifra, letra, convenções ou texto — vale para todas as músicas. */
  mode: Mode;
  onModeChange: Dispatch<SetStateAction<Mode>>;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  view: StageView;
  onViewChange: (view: StageView) => void;
  /** Sem músicas só existe o roteiro: a escolha some. */
  hasSongs?: boolean;
  isScrollEnabled: boolean;
  scrollSpeedMultiplier: number;
  onTogglePlayback: () => void;
  onSlower: () => void;
  onFaster: () => void;
  onExit: () => void;
  /** Roteiro: as configurações somem sozinhas; `onActivity` as mantém na tela. */
  controlsHidden?: boolean;
  onActivity?: () => void;
  onConfigOpenChange?: (open: boolean) => void;
};

// O contêiner dos controles deixa o toque passar para a cifra; os botões o recebem de volta.
const FLOATING = "pointer-events-auto";
// Cantos: no celular só o ícone; do tablet em diante, com rótulo, cada um num lado da tela.
// `!w-auto` vence a largura fixa do tamanho `float`, também em telas baixas.
const CORNER = `${FLOATING} md:!w-auto md:gap-2 md:px-5`;
const CORNER_LABEL = "hidden md:inline";

const DENSITY_LABELS: Record<string, string> = { normal: "normal", compact: "compacta" };

export default function StageModeControls({
  indexLabel,
  title,
  map,
  layoutMode,
  onLayoutModeChange,
  overview,
  originalKey,
  transpose,
  setTranspose,
  cultoTranspose,
  mode,
  onModeChange,
  fontSize,
  onFontSizeChange,
  view,
  onViewChange,
  hasSongs = true,
  isScrollEnabled,
  scrollSpeedMultiplier,
  onTogglePlayback,
  onSlower,
  onFaster,
  onExit,
  controlsHidden = false,
  onActivity,
  onConfigOpenChange,
}: StageModeControlsProps) {
  const speedLabel = formatScrollSpeedMultiplier(scrollSpeedMultiplier);
  const isRoteiro = view === "roteiro";
  const clock = useClock();
  // Trocar a vista ou o modo redesenha todas as cifras: o seletor desliza primeiro.
  const [pickedView, pickView] = useAfterSlide(view, onViewChange);
  const [pickedMode, pickMode] = useAfterSlide(mode, onModeChange);
  // Rolando, ficam − pausa + e o sair; os cantos somem sem mudar de lugar.
  const isPlaying = !overview && isScrollEnabled;
  // Movimento "Surgir": some encolhendo, volta com leve mola, sem sair do lugar.
  const surge = "duration-(--motion-appear) ease-motion-spring";
  const away = "invisible scale-75 opacity-0";
  const whilePaused = `${surge} ${isPlaying ? away : ""}`;
  // Os dois lados do centro: velocidade na rolagem (só enquanto anda), telas na visão geral.
  // − e + saem de dentro do play: cada um volta para o lado dele.
  const sideAway = !overview && !isScrollEnabled;
  const sideClasses = `${FLOATING} ${surge}`;
  const leftSide = `${sideClasses} ${sideAway ? `${away} translate-x-8` : ""}`;
  const rightSide = `${sideClasses} ${sideAway ? `${away} -translate-x-8` : ""}`;

  return (
    <>
      {/* Cabeçalho: título, mapa e só o Sair. Altura fixa (a rolagem calcula posições a partir dela).
          Celular e tablet: título e, embaixo, o mapa. Desktop (xl): tudo numa linha. */}
      <div
        id={TOP_BAR_ID}
        className="fixed top-0 inset-x-0 z-50 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border-b border-border bg-background/90 px-4 pt-1.5 pb-2 backdrop-blur-sm sm:px-6 lg:px-8 xl:grid-cols-[minmax(0,45%)_minmax(0,1fr)_auto]"
      >
        <div className="flex h-10 min-w-0 items-center gap-2">
          {indexLabel && (
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{indexLabel}</span>
          )}
          {/* Mesmo título do cabeçalho da liturgia quando preso: heading-lg, só com o corpo menor. */}
          <Text variant="heading-lg" as="span" size={isRoteiro ? "lg" : "base"} className="truncate">
            {title}
          </Text>
        </div>
        {/* No roteiro não há mapa nem segunda linha: sobra tela para o texto. */}
        {!isRoteiro && (
          <div className="col-span-2 row-start-2 flex h-9 min-w-0 items-center xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:justify-end">
            {map}
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Sair do Modo Palco"
          title="Sair do Modo Palco"
          onClick={onExit}
          className={`col-start-2 row-start-1 size-10 hover:bg-surface-subtle hover:text-foreground xl:col-start-3`}
        >
          <X className="size-5" />
        </Button>
      </div>

      {/* Controles flutuantes (zona do polegar): cinco posições fixas, para nada saltar entre parado,
          rolando e visão geral. Canto esquerdo troca o layout, direito abre as configurações. */}
      <div
        data-testid="stage-dock"
        onPointerDownCapture={onActivity}
        onKeyDownCapture={onActivity}
        // Mesma distância do rodapé dos flutuantes fora do Palco: 16px no celular, 32px dali em diante.
        className={`pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto grid max-w-[430px] grid-cols-[1fr_auto_auto_auto_1fr] items-center gap-2 px-2.5 sm:bottom-[max(2rem,env(safe-area-inset-bottom))] md:max-w-none md:px-6 lg:px-8`}
      >
        <div className="flex justify-start">
          <Button
            variant="floating"
            size="float"
            hidden={isRoteiro}
            aria-label={overview ? "Rolagem" : "Cifra inteira"}
            title={overview ? "Rolagem" : "Cifra inteira"}
            onClick={() => onLayoutModeChange(layoutMode === "overview" ? "scroll" : "overview")}
            className={`${CORNER} ${whilePaused}`}
          >
            {overview ? <MoveVertical /> : <Columns3 />}
            <span className={CORNER_LABEL}>{overview ? "Rolagem" : "Cifra inteira"}</span>
          </Button>
        </div>

        {isRoteiro ? (
          // Relógio no lugar do play: mesma posição e tamanho.
          <div
            role="timer"
            aria-label="Hora atual"
            className={cn(
              buttonVariants({ size: "pill" }),
              "col-start-3 cursor-default text-[1.75rem] font-semibold tabular-nums hover:bg-primary"
            )}
          >
            {/* Surge ao entrar na vista; a virada do minuto não anima. */}
            <span className="animate-motion-swap">{clock}</span>
          </div>
        ) : overview ? (
          <>
            <Button
              variant="floating"
              size="float"
              aria-label="Tela anterior"
              onClick={overview.onPrev}
              disabled={!overview.canPrev}
              className={leftSide}
            >
              <ChevronLeft />
            </Button>
            <div
              className={cn(
                buttonVariants({ variant: "floating", size: "pill" }),
                "cursor-default font-semibold tabular-nums text-muted-foreground hover:bg-background"
              )}
            >
              <span key={overview.position} className="animate-motion-swap">
                {overview.position}
              </span>
            </div>
            <Button
              variant="floating"
              size="float"
              aria-label="Próxima tela"
              onClick={overview.onNext}
              disabled={!overview.canNext}
              className={rightSide}
            >
              <ChevronRight />
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="floating"
              size="float"
              aria-label="Mais devagar"
              onClick={onSlower}
              disabled={scrollSpeedMultiplier <= SCROLL_SPEED_MULTIPLIERS[0]}
              className={leftSide}
            >
              <Minus />
            </Button>
            <Button
              // Parado: cor primária do sistema; rolando: o azul de base do sistema (secondary).
              variant={isScrollEnabled ? "secondary" : "default"}
              size="pill"
              aria-label={isScrollEnabled ? `Pausar rolagem (${speedLabel})` : `Ligar rolagem (${speedLabel})`}
              onClick={onTogglePlayback}
              className={`${FLOATING} font-semibold tabular-nums`}
            >
              <span key={isScrollEnabled ? "pause" : "play"} className="flex animate-motion-swap items-center gap-2">
                {isScrollEnabled ? (
                  <>
                    <Pause />
                    {speedLabel}
                  </>
                ) : (
                  <Play />
                )}
              </span>
            </Button>
            <Button
              variant="floating"
              size="float"
              aria-label="Mais rápido"
              onClick={onFaster}
              disabled={scrollSpeedMultiplier >= SCROLL_SPEED_MULTIPLIERS[SCROLL_SPEED_MULTIPLIERS.length - 1]}
              className={rightSide}
            >
              <Plus />
            </Button>
          </>
        )}

        <div
          className={`col-start-5 flex justify-end transition-[opacity,visibility] duration-300 ${
            controlsHidden && isRoteiro ? "invisible opacity-0" : ""
          }`}
        >
          {/* Mesmo padrão do ServiceConfig (tela do culto): Popover, título em
              text-primary e grupos de rótulo text-xs text-muted-foreground. */}
          <Popover onOpenChange={onConfigOpenChange}>
            <PopoverTrigger asChild>
              <Button
                variant="floating"
                size="float"
                aria-label="Configurações"
                className={`${CORNER} ${whilePaused}`}
              >
                <SlidersHorizontal />
                <span className={CORNER_LABEL}>Configurações</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" align="end" className="max-h-[70vh] w-72 overflow-y-auto">
              <div className="flex flex-col gap-4">
                <p className="text-sm font-semibold text-primary">Configurações</p>

                {hasSongs && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-muted-foreground">Mostrar</span>
                    <ToggleGroup
                      type="single"
                      aria-label="Mostrar"
                      value={pickedView}
                      onValueChange={(value) => {
                        if (value) pickView(value as StageView);
                      }}
                      className="w-full"
                    >
                      {VIEW_OPTIONS.map((option) => (
                        <ToggleGroupItem key={option.value} value={option.value} className="flex-1">
                          {option.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                )}

                {!isRoteiro && (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted-foreground">Modo</span>
                      <ModeButtonSet
                        mode={pickedMode}
                        setMode={(next) => pickMode(typeof next === "function" ? next(pickedMode) : next)}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted-foreground">Tom</span>
                      <KeyButtonSet
                        originalKey={originalKey}
                        transpose={transpose}
                        setTranspose={setTranspose}
                        applyAfterSlide
                      />
                      {cultoTranspose !== undefined && (
                        <ServiceKeyNotice
                          originalKey={originalKey}
                          transpose={transpose}
                          cultoTranspose={cultoTranspose}
                          onReset={() => setTranspose(cultoTranspose)}
                        />
                      )}
                    </div>
                  </>
                )}

                {overview ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted-foreground">Colunas</span>
                      <ColumnButtons
                        id="stage-overview-columns"
                        columns={overview.settings.columns}
                        setColumns={(value) =>
                          overview.onChange({
                            columns: typeof value === "function" ? value(overview.settings.columns) : value,
                          })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted-foreground">Tamanho da fonte</span>
                      <div className="flex items-center gap-2">
                        <IncreaseDecreaseButtonSet
                          stringValue={(overview.settings.fontSize || overview.fit?.fontSize || OVERVIEW_FONT_MIN).toString()}
                          setStringValue={(value) => {
                            const parsed = parseInt(value, 10);
                            if (Number.isNaN(parsed)) return;
                            overview.onChange({ fontSize: Math.min(FONT_MAX, Math.max(OVERVIEW_FONT_MIN, parsed)) });
                          }}
                          increase={() => {
                            const base = overview.settings.fontSize || overview.fit?.fontSize || OVERVIEW_FONT_MIN;
                            overview.onChange({ fontSize: Math.min(FONT_MAX, base + 1) });
                          }}
                          decrease={() => {
                            const base = overview.settings.fontSize || overview.fit?.fontSize || OVERVIEW_FONT_MIN;
                            overview.onChange({ fontSize: Math.max(OVERVIEW_FONT_MIN, base - 1) });
                          }}
                          increaseDisabled={!overview.editable}
                          decreaseDisabled={!overview.editable}
                        />
                        <Button
                          variant={overview.settings.fontSize === 0 ? "default" : "outline"}
                          size="sm"
                          disabled={!overview.editable}
                          onClick={() => overview.onChange({ fontSize: 0 })}
                        >
                          Auto
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted-foreground">Densidade</span>
                      <ToggleGroup
                        type="single"
                        value={overview.settings.density}
                        onValueChange={(value) => {
                          if (value) overview.onChange({ density: value as OverviewSettings["density"] });
                        }}
                      >
                        <ToggleGroupItem value="auto" aria-label="Automática" className="px-4" disabled={!overview.editable}>
                          AUTO
                        </ToggleGroupItem>
                        <ToggleGroupItem value="normal" aria-label="Normal" disabled={!overview.editable}>
                          <Rows2 />
                        </ToggleGroupItem>
                        <ToggleGroupItem value="compact" aria-label="Compacta" disabled={!overview.editable}>
                          <Rows3 />
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </div>

                    {overview.fit && (
                      <p className="text-xs text-muted-foreground">
                        {overview.fit.overflow
                          ? "Não coube na tela: a música rola. Reduza a fonte ou aumente as colunas."
                          : `Agora: ${overview.fit.columns} ${overview.fit.columns === 1 ? "coluna" : "colunas"} · ${
                              overview.fit.fontSize
                            }px · ${DENSITY_LABELS[overview.fit.density]}`}
                      </p>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!overview.editable}
                      onClick={() => overview.onChange({ columns: 0, fontSize: 0, density: "auto" })}
                    >
                      Redefinir para automático
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-muted-foreground">Tamanho da fonte</span>
                    <IncreaseDecreaseButtonSet
                      stringValue={fontSize.toString()}
                      setStringValue={(value) => {
                        const parsed = parseInt(value, 10);
                        if (Number.isNaN(parsed)) return;
                        onFontSizeChange(Math.min(FONT_MAX, Math.max(FONT_MIN, parsed)));
                      }}
                      increase={() => onFontSizeChange(Math.min(FONT_MAX, fontSize + FONT_STEP))}
                      decrease={() => onFontSizeChange(Math.max(FONT_MIN, fontSize - FONT_STEP))}
                      increaseDisabled={fontSize >= FONT_MAX}
                      decreaseDisabled={fontSize <= FONT_MIN}
                    />
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </>
  );
}
