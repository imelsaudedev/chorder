"use client";

import { Mode } from "@/components/config/config";
import SongConfigProvider from "@/components/config/SongConfig";
import ArrangementView from "@/components/song/ArrangementView";
import SongMap from "@/components/song/SongMap";
import { readStorage, useLocalStorageState, writeStorage } from "@/hooks/useLocalStorageState";
import { ClientServiceUnit } from "@/prisma/models";
import { Play, X } from "lucide-react";
import { SetStateAction, useEffect, useLayoutEffect, useRef, useState } from "react";
import StageModeControls, {
  FONT_MAX,
  FONT_MIN,
  FOOTER_HEIGHT_PX,
  FOOTER_ID,
  StageLayoutMode,
  TOP_BAR_HEIGHT_PX,
  TOP_BAR_ID,
} from "./StageModeControls";
import StageOverview, { DEFAULT_OVERVIEW_SETTINGS, OverviewFit, OverviewSettings } from "./StageOverview";
import { songDisplayTitle } from "@/components/service/ServicePlanEditor/unitSummary";
import StageRoteiroItem, { roteiroMeta, roteiroTitle, roteiroTypeLabel } from "./StageRoteiroItem";
import {
  DEFAULT_SCROLL_SPEED_MULTIPLIER,
  findSongIndex,
  formatScrollSpeedMultiplier,
  multiplierToPxPerSecond,
  nextStopPosition,
  stepScrollSpeed,
  useAutoScroll,
} from "./useAutoScroll";
import { requestStageModeExit, useStageModeBack } from "./useStageModeHistory";
import { useStageKeyboard } from "./useStageKeyboard";
import { useWakeLock } from "./useWakeLock";

/** Ordem do culto no Palco: músicas (índice entre as músicas) e, quando "Exibir roteiro" está ligado, os demais itens. */
export type StageFlowEntry =
  | { kind: "song"; songIndex: number }
  | { kind: "item"; unit: ClientServiceUnit };

type StageModeProps = {
  /** Só as músicas — tom e velocidade são indexados por elas. */
  units: ClientServiceUnit[];
  /** Ordem completa do culto (músicas + itens do roteiro). Sem ela, o Palco mostra só as músicas. */
  flow?: StageFlowEntry[];
  /** Música em que o Modo Palco abre (a que estava visível na tela normal). */
  initialIndex: number;
  /** Fonte que o usuário já usa na tela normal — ponto de partida do Modo
   * Palco, antes de qualquer ajuste próprio salvo. */
  initialFontSize: number;
  /** Tom por música, elevado pelo ServiceView — ponto de partida do Modo
   * Palco, e devolvido em onExit para a tela normal continuar dali. */
  initialTransposes: number[];
  /** Avisa a cada troca de tom (índice da música e novo valor), na hora: quem guarda o ajuste no
   * aparelho não pode esperar a saída do Palco, senão recarregar dentro dele perderia a troca. */
  onTransposeChange?: (songIndex: number, value: number) => void;
  /** Avisa quando a rolagem automática liga ou desliga (quem atualiza o conteúdo espera ela parar). */
  onAutoScrollChange?: (active: boolean) => void;
  /** Recebe a música em que o músico estava e o tom de cada uma, pra tela
   * normal voltar no mesmo ponto. */
  onExit: (currentIndex: number, transposes: number[]) => void;
};

// Dois toques: o segundo precisa vir logo e perto do primeiro.
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DISTANCE_PX = 48;
// Tempo em que a velocidade fica em destaque no meio da tela depois de mudar.
const SPEED_NOTICE_MS = 1000;

// Velocidade é lembrada por música (arranjo) no aparelho — ver §6.5 da spec.
// A fonte é única pro Modo Palco inteiro: depende do aparelho e da distância
// até a tela, e assim a letra não muda de tamanho de uma música pra outra.
const FONT_SIZE_KEY = "modo-palco:fontSize";
// "Exibir roteiro" também é do aparelho; desligado por padrão.
const SHOW_ROTEIRO_KEY = "modo-palco:showRoteiro";
// Layout do Palco: "scroll" (rolagem, 1 coluna) ou "overview" (visão geral: a música inteira numa tela).
const LAYOUT_KEY = "modo-palco:layout";
// Modo de exibição (cifra, letra, convenções, texto): único pro Palco inteiro e do aparelho, como a fonte —
// o baterista, por exemplo, deixa em "Convenções" sem precisar trocar a cada música.
const MODE_KEY = "modo-palco:mode";
const STAGE_MODES: readonly Mode[] = ["chords", "lyrics", "conventions", "text"];

function arrangementKey(unit: ClientServiceUnit) {
  const arrangement = unit.arrangement;
  return arrangement?.id ?? arrangement?.originalArrangementId ?? "sem-arranjo";
}

function scrollSpeedKey(unit: ClientServiceUnit) {
  return `modo-palco:${arrangementKey(unit)}:scrollSpeed`;
}

// Ajustes da visão geral (colunas, fonte, densidade) também são por arranjo, no aparelho.
function overviewKey(unit: ClientServiceUnit) {
  return `modo-palco:${arrangementKey(unit)}:overview`;
}

/** Tela da visão geral: uma música, ou os itens do roteiro seguidos (juntos numa tela só). */
type Screen = { kind: "song"; songIndex: number } | { kind: "items"; units: ClientServiceUnit[] };

function buildScreens(flow: StageFlowEntry[]): Screen[] {
  const screens: Screen[] = [];
  flow.forEach((entry) => {
    if (entry.kind === "song") {
      screens.push({ kind: "song", songIndex: entry.songIndex });
      return;
    }
    const last = screens[screens.length - 1];
    if (last?.kind === "items") last.units.push(entry.unit);
    else screens.push({ kind: "items", units: [entry.unit] });
  });
  return screens;
}

function screenOfSong(screens: Screen[], songIndex: number): number {
  const index = screens.findIndex((screen) => screen.kind === "song" && screen.songIndex === songIndex);
  return index >= 0 ? index : 0;
}

/** Música "mais próxima" de uma tela (a anterior; se não houver, a seguinte). */
function nearestSongOfScreen(screens: Screen[], position: number): number {
  for (let i = position; i >= 0; i--) {
    const screen = screens[i];
    if (screen?.kind === "song") return screen.songIndex;
  }
  for (let i = position; i < screens.length; i++) {
    const screen = screens[i];
    if (screen?.kind === "song") return screen.songIndex;
  }
  return 0;
}

/** Música "mais próxima" de uma posição do fluxo (a anterior; se não houver, a seguinte). */
function nearestSongIndex(flow: StageFlowEntry[], position: number): number {
  for (let i = position; i >= 0; i--) {
    const entry = flow[i];
    if (entry?.kind === "song") return entry.songIndex;
  }
  for (let i = position; i < flow.length; i++) {
    const entry = flow[i];
    if (entry?.kind === "song") return entry.songIndex;
  }
  return 0;
}

/**
 * Modo Palco: as músicas do culto com interface limpa, em dois layouts —
 * rolagem (uma única rolagem contínua, 1 coluna, com rolagem automática) ou
 * visão geral (cada música inteira numa tela, em colunas, com fonte e
 * densidade encaixadas automaticamente). Tom e velocidade valem para a música
 * que está na tela; a fonte da rolagem é a mesma para todas. Ocupa a tela
 * toda do aparelho (Fullscreen API) quando o navegador permite.
 */
export default function StageMode({
  units,
  flow,
  initialIndex,
  initialFontSize,
  initialTransposes,
  onTransposeChange,
  onAutoScrollChange,
  onExit,
}: StageModeProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const entryRefs = useRef<(HTMLElement | null)[]>([]);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  // Item do roteiro que está no topo da tela (rolagem, com "Exibir roteiro" ligado).
  const [currentItem, setCurrentItem] = useState<ClientServiceUnit | null>(null);
  // Rolagem automática sempre começa desligada ao entrar, por segurança
  // (nunca liga sozinha).
  const [isScrollEnabled, setIsScrollEnabled] = useState(false);

  // Onde a rolagem automática parou sozinha (fim de uma música ou item): mostra "Toque para continuar".
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);

  // Velocidade recém-mudada (por toque, tecla ou botão), mostrada por um instante. Objeto novo a cada
  // mudança para o tempo recomeçar mesmo quando o valor é o mesmo (limite da escala).
  const [speedNotice, setSpeedNotice] = useState<{ speed: number } | null>(null);
  useEffect(() => {
    if (!speedNotice) return;
    const timer = setTimeout(() => setSpeedNotice(null), SPEED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [speedNotice]);

  // Tom é só da sessão, elevado pelo ServiceView para sobreviver à troca
  // entre o modo normal e o Modo Palco; fonte e velocidade vêm do aparelho.
  // Sempre do tamanho das músicas: se o ServiceView mandar menos tons (ex.:
  // calculou antes do culto terminar de carregar), o que falta vale 0.
  const [transposes, setTransposes] = useState(() => units.map((_, i) => initialTransposes[i] ?? 0));
  const [fontSize, setFontSize] = useLocalStorageState(
    FONT_SIZE_KEY,
    Math.min(FONT_MAX, Math.max(FONT_MIN, initialFontSize))
  );
  const [showRoteiro, setShowRoteiro] = useLocalStorageState(SHOW_ROTEIRO_KEY, false);
  const [layoutMode, setLayoutMode] = useLocalStorageState<StageLayoutMode>(LAYOUT_KEY, "scroll");
  const [storedMode, setMode] = useLocalStorageState<Mode>(MODE_KEY, "chords");
  // Valor salvo que não é um modo conhecido (edição manual, versão antiga) volta ao padrão.
  const mode: Mode = STAGE_MODES.includes(storedMode) ? storedMode : "chords";
  const isOverview = layoutMode === "overview";
  const [scrollSpeeds, setScrollSpeeds] = useState(() =>
    units.map((unit) => readStorage(scrollSpeedKey(unit), DEFAULT_SCROLL_SPEED_MULTIPLIER))
  );
  const [overviewSettings, setOverviewSettings] = useState<OverviewSettings[]>(() =>
    units.map((unit) => ({ ...DEFAULT_OVERVIEW_SETTINGS, ...readStorage<Partial<OverviewSettings>>(overviewKey(unit), {}) }))
  );
  const [overviewFit, setOverviewFit] = useState<OverviewFit | null>(null);

  // Fluxo visível: com o roteiro desligado, só as músicas (comportamento de sempre).
  const fullFlow: StageFlowEntry[] = flow ?? units.map((_, songIndex) => ({ kind: "song", songIndex }));
  const visibleFlow = showRoteiro ? fullFlow : fullFlow.filter((entry) => entry.kind === "song");
  const flowRef = useRef(visibleFlow);
  flowRef.current = visibleFlow;

  // Visão geral: telas (músicas e grupos de itens seguidos) e a tela atual.
  const screens = buildScreens(visibleFlow);
  const [screenIndex, setScreenIndex] = useState(() => screenOfSong(screens, initialIndex));
  const safeScreenIndex = Math.min(screenIndex, Math.max(0, screens.length - 1));
  const screen: Screen | undefined = screens[safeScreenIndex];
  const overviewSongIndex = screen
    ? screen.kind === "song"
      ? screen.songIndex
      : nearestSongOfScreen(screens, safeScreenIndex)
    : 0;

  // Música "ativa": a que tom, velocidade e ajustes valem. Na rolagem é a do topo da tela; na visão geral, a da tela.
  const activeIndex = isOverview ? overviewSongIndex : currentIndex;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const overviewSongRef = useRef(overviewSongIndex);
  if (isOverview) overviewSongRef.current = overviewSongIndex;

  function goScreen(delta: number) {
    setScreenIndex((index) => Math.min(screens.length - 1, Math.max(0, Math.min(index, screens.length - 1) + delta)));
  }

  // Alturas do cabeçalho e do rodapé: medidas, porque no tablet/desktop (e na visão geral) o cabeçalho é uma linha só.
  const [topBarHeight, setTopBarHeight] = useState(TOP_BAR_HEIGHT_PX);
  const topBarHeightRef = useRef(topBarHeight);
  topBarHeightRef.current = topBarHeight;
  const [footerHeight, setFooterHeight] = useState(FOOTER_HEIGHT_PX);
  useEffect(() => {
    const top = document.getElementById(TOP_BAR_ID);
    const footer = document.getElementById(FOOTER_ID);
    if (!top || !footer) return;
    const update = () => {
      setTopBarHeight(top.offsetHeight);
      setFooterHeight(footer.offsetHeight);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(top);
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  // Início (scrollTop) de cada entrada visível — músicas e itens —, em ordem. (Rolagem.)
  function getStarts(): number[] {
    return flowRef.current.map((_, i) => (entryRefs.current[i]?.offsetTop ?? 0) - topBarHeightRef.current);
  }

  function scrollToSong(songIndex: number) {
    const container = contentRef.current;
    if (!container) return;
    const position = flowRef.current.findIndex((entry) => entry.kind === "song" && entry.songIndex === songIndex);
    container.scrollTop = getStarts()[position] ?? 0;
    setStoppedAt(null);
    setCurrentIndex(songIndex);
    setCurrentItem(null);
  }

  const onAutoScrollChangeRef = useRef(onAutoScrollChange);
  onAutoScrollChangeRef.current = onAutoScrollChange;
  const isAutoScrolling = isScrollEnabled && !isOverview;
  useEffect(() => {
    onAutoScrollChangeRef.current?.(isAutoScrolling);
    return () => onAutoScrollChangeRef.current?.(false);
  }, [isAutoScrolling]);

  useAutoScroll({
    containerRef: contentRef,
    isEnabled: isScrollEnabled && !isOverview,
    speedPxPerSecond: multiplierToPxPerSecond(scrollSpeeds[activeIndex]),
    // Para no início da próxima música ou, com o roteiro ligado, do próximo
    // item: entre músicas costuma haver fala, oração ou transição, e o item
    // precisa ser lido sem a rolagem passando por cima.
    getStopPosition: (scrollTop) => nextStopPosition(getStarts(), scrollTop, Number.POSITIVE_INFINITY),
    onReachEnd: () => {
      setIsScrollEnabled(false);
      const el = contentRef.current;
      // No fim do conteúdo não há o que continuar.
      if (el && el.scrollTop < el.scrollHeight - el.clientHeight - 1) setStoppedAt(el.scrollTop);
    },
  });

  function togglePlayback() {
    setStoppedAt(null);
    setIsScrollEnabled((enabled) => !enabled);
  }

  // Toques na cifra: um liga e pausa; dois na metade direita aceleram e, na esquerda, reduzem. O
  // primeiro toque age na hora e o segundo o desfaz, então a rolagem fica como estava. Botões
  // (minimizar bloco, etc.) ficam com a própria ação, e o toque que só fecha as Configurações não conta.
  const wasPopoverOpen = useRef(false);
  const lastTap = useRef<{ time: number; x: number; y: number; stoppedAt: number | null } | null>(null);
  function onContentClick(event: React.MouseEvent<HTMLDivElement>) {
    if (wasPopoverOpen.current) return;
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select, label, [role="button"]')) return;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    const previous = lastTap.current;
    const isDouble =
      !!previous &&
      time - previous.time <= DOUBLE_TAP_MS &&
      Math.hypot(x - previous.x, y - previous.y) <= DOUBLE_TAP_DISTANCE_PX;
    lastTap.current = isDouble ? null : { time, x, y, stoppedAt };
    togglePlayback();
    if (!isDouble) return;
    setStoppedAt(previous.stoppedAt);
    const { left, width } = event.currentTarget.getBoundingClientRect();
    changeCurrentScrollSpeed(x >= left + width / 2 ? 1 : -1);
  }

  // Tela sempre ligada; se o aparelho não suporta, só avisa (discreto).
  const { isUnavailable: isWakeLockUnavailable } = useWakeLock();
  const [isWakeLockNoticeDismissed, setIsWakeLockNoticeDismissed] = useState(false);

  // Botão voltar do aparelho e botão de sair seguem o mesmo caminho: o
  // histórico volta uma entrada e o popstate fecha o modo.
  useStageModeBack(() => onExit(activeIndexRef.current, transposes));
  const exitRef = useRef(() => {});
  exitRef.current = () => requestStageModeExit(() => onExit(activeIndexRef.current, transposes));

  // Tela cheia de verdade: o navegador some enquanto o Palco está aberto. Só
  // onde a Fullscreen API existe (iPhone/Safari não tem — aí segue sem). Sair
  // da tela cheia por fora (Esc, gesto do sistema) fecha o Palco junto.
  useEffect(() => {
    const root = document.documentElement;
    let entered = false;
    if (typeof root.requestFullscreen === "function") {
      root
        .requestFullscreen()
        .then(() => {
          entered = true;
        })
        .catch(() => {});
    }
    const onChange = () => {
      if (!document.fullscreenElement && entered) {
        entered = false;
        exitRef.current();
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      entered = false;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  // Abre na música que estava visível na tela normal.
  useLayoutEffect(() => {
    scrollToSong(initialIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ligar/desligar o roteiro muda o conteúdo: volta pra música atual.
  const isFirstRoteiroRender = useRef(true);
  useLayoutEffect(() => {
    if (isFirstRoteiroRender.current) {
      isFirstRoteiroRender.current = false;
      return;
    }
    if (isOverview) setScreenIndex(screenOfSong(screens, activeIndexRef.current));
    else scrollToSong(currentIndexRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRoteiro]);

  // Trocar de layout mantém a música: rolagem → visão geral abre na tela dela; visão geral → rolagem rola até ela.
  const previousLayout = useRef(layoutMode);
  useLayoutEffect(() => {
    if (previousLayout.current === layoutMode) return;
    previousLayout.current = layoutMode;
    setIsScrollEnabled(false);
    setStoppedAt(null);
    if (layoutMode === "overview") setScreenIndex(screenOfSong(screens, currentIndexRef.current));
    else scrollToSong(overviewSongRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutMode]);

  // O "atual" na rolagem é o que está no topo da tela e muda conforme rola: uma
  // música (com tom, velocidade e mapa dela) ou um item do roteiro. Com um item
  // no topo, os controles seguem valendo pra música mais próxima.
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;
    const onScroll = () => {
      const current = flowRef.current;
      const position = findSongIndex(getStarts(), container.scrollTop);
      const entry = current[position];
      if (!entry) return;
      if (entry.kind === "song") {
        setCurrentIndex(entry.songIndex);
        setCurrentItem(null);
      } else {
        setCurrentIndex(nearestSongIndex(current, position));
        setCurrentItem(entry.unit);
      }
    };
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutMode]);

  // Teclado e pedal: trocam de música (de tela, na visão geral); + e − mudam a velocidade; Espaço e
  // Enter ligam e pausam. Ver useStageKeyboard.
  useStageKeyboard({
    layout: isOverview ? "overview" : "scroll",
    onSong: (delta) => {
      if (isOverview) goScreen(delta);
      else {
        let target = activeIndexRef.current + delta;
        // Com um item do roteiro no topo, vale a música que vem depois (ou antes) dele na ordem.
        const container = contentRef.current;
        if (currentItem && container) {
          const position = findSongIndex(getStarts(), container.scrollTop);
          const around = delta > 0 ? flowRef.current.slice(position + 1) : flowRef.current.slice(0, position).reverse();
          const entry = around.find((item) => item.kind === "song");
          target = entry?.kind === "song" ? entry.songIndex : -1;
        }
        if (target >= 0 && target < units.length) scrollToSong(target);
      }
    },
    onSpeed: (direction) => changeCurrentScrollSpeed(direction),
    onTogglePlayback: togglePlayback,
  });

  // Esconde NavBar/ServiceHeader (fora da árvore do ServiceView) via classe
  // global.
  useEffect(() => {
    document.documentElement.classList.add("stage-mode-active");
    return () => document.documentElement.classList.remove("stage-mode-active");
  }, []);

  function setCurrentTranspose(action: SetStateAction<number>) {
    // O novo valor sai do estado atual (e não de dentro do updater): chamar o callback do pai
    // dentro dele violaria as regras do React (atualizar outro componente durante a renderização).
    const current = transposes[activeIndex] ?? 0;
    const next = typeof action === "function" ? action(current) : action;
    if (next === current) return;
    setTransposes((prev) => prev.map((value, i) => (i === activeIndex ? next : value)));
    onTransposeChange?.(activeIndex, next);
  }

  function changeCurrentScrollSpeed(direction: 1 | -1) {
    const speed = stepScrollSpeed(scrollSpeeds[activeIndex], direction);
    writeStorage(scrollSpeedKey(units[activeIndex]), speed);
    setSpeedNotice({ speed });
    setScrollSpeeds((prev) => prev.map((value, i) => (i === activeIndex ? speed : value)));
  }

  const activeSettings = overviewSettings[activeIndex] ?? DEFAULT_OVERVIEW_SETTINGS;
  function changeOverviewSettings(patch: Partial<OverviewSettings>) {
    const next = { ...activeSettings, ...patch };
    writeStorage(overviewKey(units[activeIndex]), next);
    setOverviewSettings((prev) => prev.map((value, i) => (i === activeIndex ? next : value)));
  }

  const currentArrangement = units[activeIndex]?.arrangement;

  // Itens do roteiro na tela: na rolagem, o do topo; na visão geral, os da tela (seguidos ficam juntos).
  const activeItems: ClientServiceUnit[] | null =
    isOverview ? (screen?.kind === "items" ? screen.units : null) : currentItem ? [currentItem] : null;

  // Cabeçalho: música (posição, título e mapa) ou item(ns) do roteiro (tipo · título
  // e, na segunda linha, responsável · duração — a altura nunca muda).
  let indexLabel: string | null = `${activeIndex + 1}/${units.length}`;
  let title = units[activeIndex] ? songDisplayTitle(units[activeIndex]) : "";
  let headerMap: React.ReactNode =
    currentArrangement?.units && currentArrangement.units.length > 0 ? (
      <SongMap fit units={currentArrangement.units} />
    ) : null;
  if (activeItems && activeItems.length > 0) {
    indexLabel = null;
    if (activeItems.length === 1) {
      const type = roteiroTypeLabel(activeItems[0]);
      const itemTitle = roteiroTitle(activeItems[0]);
      title = itemTitle === type ? type : `${type} · ${itemTitle}`;
      headerMap = (
        <span className="truncate text-sm font-semibold text-muted-foreground">
          {roteiroMeta(activeItems[0]) || " "}
        </span>
      );
    } else {
      title = activeItems.map(roteiroTypeLabel).join(" · ");
      const totalMinutes = activeItems.reduce((sum, unit) => sum + (unit.durationMin ?? 0), 0);
      headerMap = (
        <span className="truncate text-sm font-semibold text-muted-foreground">
          {totalMinutes ? `${totalMinutes} min` : " "}
        </span>
      );
    }
  }

  return (
    // Visual claro por enquanto — o tratamento escuro fica pra quando o
    // design system tratar dark mode em todas as telas, não só aqui.
    <div className="fixed inset-0 h-dvh bg-background flex flex-col">
      {isOverview ? (
        screen && (
          <StageOverview
            key={screen.kind === "song" ? `song-${screen.songIndex}` : `items-${screen.units.map((u) => u.clientId).join(",")}`}
            screenKey={screen.kind === "song" ? `song-${screen.songIndex}` : `items-${screen.units.map((u) => u.clientId).join(",")}`}
            arrangement={screen.kind === "song" ? units[screen.songIndex]?.arrangement : null}
            items={screen.kind === "items" ? screen.units : undefined}
            transpose={screen.kind === "song" ? (transposes[screen.songIndex] ?? 0) : 0}
            mode={mode}
            settings={screen.kind === "song" ? (overviewSettings[screen.songIndex] ?? DEFAULT_OVERVIEW_SETTINGS) : DEFAULT_OVERVIEW_SETTINGS}
            maxFontSize={fontSize}
            topInset={topBarHeight}
            bottomInset={footerHeight}
            onFit={setOverviewFit}
            onSwipe={goScreen}
          />
        )
      ) : (
        // no-scrollbar: no desktop a barra de rolagem ocupava largura da área dos blocos, mas não
        // do cabeçalho e do rodapé fixos (que vão até a borda da janela) — a margem direita dos
        // blocos ficava maior. Sem a barra visível (a rolagem por roda/toque segue igual), as três
        // margens coincidem.
        <div
          ref={contentRef}
          data-testid="stage-content"
          // Antes de o Radix fechar o popover: o clique que vem depois já não o veria aberto.
          onPointerDownCapture={() => {
            wasPopoverOpen.current = !!document.querySelector("[data-radix-popper-content-wrapper]");
          }}
          onClick={onContentClick}
          className="relative flex-1 touch-manipulation select-none overflow-y-auto no-scrollbar"
        >
          <div className="px-4 sm:px-6 lg:px-8 pb-28" style={{ paddingTop: topBarHeight }}>
            {visibleFlow.map((entry, position) => {
              if (entry.kind === "item") {
                return (
                  <section
                    key={`item-${entry.unit.clientId}`}
                    ref={(el) => {
                      entryRefs.current[position] = el;
                    }}
                  >
                    <StageRoteiroItem
                      unit={entry.unit}
                      fontSize={fontSize}
                      // Vão maior entre uma música e um conjunto de itens (só na rolagem).
                      spaceBefore={visibleFlow[position - 1]?.kind === "song"}
                      spaceAfter={visibleFlow[position + 1]?.kind === "song"}
                    />
                  </section>
                );
              }
              const unit = units[entry.songIndex];
              const arrangement = unit?.arrangement;
              if (!arrangement) return null;
              return (
                <section
                  key={unit.id ?? `song-${entry.songIndex}`}
                  ref={(el) => {
                    entryRefs.current[position] = el;
                  }}
                >
                  {/* Divisor entre músicas — é onde a rolagem automática pausa. */}
                  <div className="flex items-center gap-3 py-4 text-muted-foreground select-none">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-sm font-medium truncate">
                      {entry.songIndex + 1} · {songDisplayTitle(unit)}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                  <SongConfigProvider transpose={transposes[entry.songIndex] ?? 0} columns={1} fontSize={fontSize} mode={mode}>
                    <ArrangementView arrangement={arrangement} collapsible />
                  </SongConfigProvider>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Moldura enquanto a rolagem anda: percebe-se de relance, sem cobrir o texto. */}
      {isAutoScrolling && (
        <div
          data-testid="stage-playing-frame"
          aria-hidden
          style={{ top: topBarHeight, bottom: footerHeight }}
          className="pointer-events-none fixed inset-x-0 z-40 border-4 border-secondary"
        />
      )}

      <div role="status" className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
        {speedNotice && (
          <span className="rounded-2xl border border-border bg-background/90 px-6 py-3 font-display text-4xl font-semibold tabular-nums shadow-md backdrop-blur-sm">
            {formatScrollSpeedMultiplier(speedNotice.speed)}
          </span>
        )}
      </div>

      {!isOverview && !isScrollEnabled && stoppedAt !== null && (
        <button
          type="button"
          onClick={togglePlayback}
          style={{ bottom: footerHeight + 8 }}
          className="fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-background/90 px-4 py-2 text-sm text-muted-foreground shadow-sm backdrop-blur-sm"
        >
          <Play className="size-4" aria-hidden />
          Toque para continuar
        </button>
      )}

      {isWakeLockUnavailable && !isWakeLockNoticeDismissed && (
        <button
          type="button"
          onClick={() => setIsWakeLockNoticeDismissed(true)}
          style={{ top: topBarHeight + 8 }}
          className="fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full border border-border bg-background/90 px-3 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur-sm"
        >
          A tela pode apagar neste aparelho
          <X size={12} />
        </button>
      )}

      {/* StageModeControls renderiza KeyButtonSet, que precisa de um
          SongConfigProvider ancestral — o da música ativa. */}
      <SongConfigProvider transpose={transposes[activeIndex] ?? 0} columns={1} fontSize={fontSize} mode={mode}>
        <StageModeControls
          indexLabel={indexLabel}
          title={title}
          map={headerMap}
          layoutMode={layoutMode}
          onLayoutModeChange={setLayoutMode}
          overview={
            isOverview
              ? {
                  editable: screen?.kind === "song",
                  settings: activeSettings,
                  fit: overviewFit,
                  onChange: changeOverviewSettings,
                  position: `${safeScreenIndex + 1}/${screens.length}`,
                  canPrev: safeScreenIndex > 0,
                  canNext: safeScreenIndex < screens.length - 1,
                  onPrev: () => goScreen(-1),
                  onNext: () => goScreen(1),
                }
              : undefined
          }
          originalKey={currentArrangement?.key ?? ""}
          transpose={transposes[activeIndex] ?? 0}
          setTranspose={setCurrentTranspose}
          cultoTranspose={units[activeIndex]?.semitoneTranspose ?? 0}
          mode={mode}
          onModeChange={setMode}
          fontSize={fontSize}
          onFontSizeChange={setFontSize}
          showRoteiro={showRoteiro}
          onShowRoteiroChange={setShowRoteiro}
          isScrollEnabled={isScrollEnabled}
          scrollSpeedMultiplier={scrollSpeeds[activeIndex]}
          onTogglePlayback={togglePlayback}
          onSlower={() => changeCurrentScrollSpeed(-1)}
          onFaster={() => changeCurrentScrollSpeed(1)}
          onExit={() => requestStageModeExit(() => onExit(activeIndex, transposes))}
        />
      </SongConfigProvider>
    </div>
  );
}
