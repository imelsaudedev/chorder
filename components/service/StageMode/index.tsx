"use client";

import { Mode } from "@/components/config/config";
import SongConfigProvider from "@/components/config/SongConfig";
import ArrangementView, { ArrangementViewHandle } from "@/components/song/ArrangementView";
import SongMap from "@/components/song/SongMap";
import { Button } from "@/components/ui/button";
import { readStorage, useLocalStorageState, writeStorage } from "@/hooks/useLocalStorageState";
import { ClientServiceUnit } from "@/prisma/models";
import { Play, X } from "lucide-react";
import { SetStateAction, useEffect, useLayoutEffect, useRef, useState } from "react";
import StageModeControls, {
  FONT_MAX,
  FONT_MIN,
  StageLayoutMode,
  StageView,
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
import { RoteiroTimesContext } from "./roteiroTimes";
import { useAutoHide } from "./useAutoHide";
import { requestStageModeExit, useStageModeBack } from "./useStageModeHistory";
import { useStageKeyboard } from "./useStageKeyboard";
import { useWakeLock } from "./useWakeLock";

/**
 * Ordem do culto no Palco: músicas com cifra (índice entre as músicas) e itens do roteiro. Na vista
 * "Roteiro" tudo é item, e `songIndex` marca qual deles é uma música.
 */
export type StageFlowEntry =
  | { kind: "song"; songIndex: number }
  | { kind: "item"; unit: ClientServiceUnit; songIndex?: number };

/** Item da vista "Roteiro": todos os itens do plano, na ordem. */
export type StageRoteiroEntry = { unit: ClientServiceUnit; songIndex?: number };

type StageModeProps = {
  /** Só as músicas — tom e velocidade são indexados por elas. */
  units: ClientServiceUnit[];
  /** Ordem completa do culto (músicas + itens do roteiro). Sem ela, o Palco mostra só as músicas. */
  flow?: StageFlowEntry[];
  /** Todos os itens do culto, para a vista "Roteiro" (sem cifras). */
  roteiro?: StageRoteiroEntry[];
  /** Horário previsto de cada item, pelo `clientId`. */
  times?: Record<string, string>;
  /** Aba da liturgia de onde se entrou: "roteiro" abre sem cifras. */
  entry?: "roteiro" | "cifras";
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
// Altura da tela, abaixo do cabeçalho, que decide qual bloco o mapa destaca.
const ACTIVE_BLOCK_LINE = 0.25;

// Velocidade é lembrada por música (arranjo) no aparelho — ver §6.5 da spec.
// A fonte é única pro Modo Palco inteiro: depende do aparelho e da distância
// até a tela, e assim a letra não muda de tamanho de uma música pra outra.
const FONT_SIZE_KEY = "modo-palco:fontSize";
// Cifras ou Tudo (com os itens do roteiro) é do aparelho; "Roteiro" não é guardado, quem decide é a
// aba de onde se entra. O nome da chave vem do antigo "Exibir roteiro".
const SHOW_ROTEIRO_KEY = "modo-palco:showRoteiro";
// Fonte de leitura da vista "Roteiro", separada da das cifras (celular sobre o púlpito).
const ROTEIRO_FONT_SIZE_KEY = "modo-palco:fontSizeRoteiro";
const ROTEIRO_FONT_SIZE_DEFAULT = 21;
// Respiro entre o fim da música e a barra de controles na visão geral.
const DOCK_GAP_PX = 8;
const NO_TIMES: Record<string, string> = {};
// Quanto da tela uma tecla ou pisada rola na vista "Roteiro".
const ROTEIRO_PAGE = 0.7;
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
    const songIndex = flow[i]?.songIndex;
    if (songIndex !== undefined) return songIndex;
  }
  for (let i = position; i < flow.length; i++) {
    const songIndex = flow[i]?.songIndex;
    if (songIndex !== undefined) return songIndex;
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
  roteiro,
  entry: entryTab = "cifras",
  times = NO_TIMES,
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
  const hasSongs = units.length > 0;
  const [view, setView] = useState<StageView>(() => {
    if (!hasSongs || entryTab === "roteiro") return "roteiro";
    return readStorage(SHOW_ROTEIRO_KEY, false) ? "tudo" : "cifras";
  });
  const isRoteiro = view === "roteiro";
  function changeView(next: StageView) {
    if (next !== "roteiro") writeStorage(SHOW_ROTEIRO_KEY, next === "tudo");
    setView(next);
  }
  const [roteiroFontSize, setRoteiroFontSize] = useLocalStorageState(ROTEIRO_FONT_SIZE_KEY, ROTEIRO_FONT_SIZE_DEFAULT);
  const [layoutMode, setLayoutMode] = useLocalStorageState<StageLayoutMode>(LAYOUT_KEY, "scroll");
  const [storedMode, setMode] = useLocalStorageState<Mode>(MODE_KEY, "chords");
  // Valor salvo que não é um modo conhecido (edição manual, versão antiga) volta ao padrão.
  const mode: Mode = STAGE_MODES.includes(storedMode) ? storedMode : "chords";
  // A visão geral é da cifra: no roteiro vale sempre a rolagem.
  const isOverview = !isRoteiro && layoutMode === "overview";
  const [scrollSpeeds, setScrollSpeeds] = useState(() =>
    units.map((unit) => readStorage(scrollSpeedKey(unit), DEFAULT_SCROLL_SPEED_MULTIPLIER))
  );
  const [overviewSettings, setOverviewSettings] = useState<OverviewSettings[]>(() =>
    units.map((unit) => ({ ...DEFAULT_OVERVIEW_SETTINGS, ...readStorage<Partial<OverviewSettings>>(overviewKey(unit), {}) }))
  );
  const [overviewFit, setOverviewFit] = useState<OverviewFit | null>(null);

  // Fluxo visível: só as músicas ("Cifras"), músicas e itens ("Tudo") ou todos os itens ("Roteiro").
  const fullFlow: StageFlowEntry[] = flow ?? units.map((_, songIndex) => ({ kind: "song", songIndex }));
  const roteiroFlow: StageFlowEntry[] = (roteiro ?? []).map((item) => ({ kind: "item", ...item }));
  const visibleFlow = isRoteiro
    ? roteiroFlow
    : view === "tudo"
      ? fullFlow
      : fullFlow.filter((entry) => entry.kind === "song");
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

  // Altura do cabeçalho: medida, porque no desktop ele é uma linha só.
  const [topBarHeight, setTopBarHeight] = useState(TOP_BAR_HEIGHT_PX);
  const topBarHeightRef = useRef(topBarHeight);
  topBarHeightRef.current = topBarHeight;
  useEffect(() => {
    const top = document.getElementById(TOP_BAR_ID);
    if (!top) return;
    const update = () => setTopBarHeight(top.offsetHeight);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(top);
    return () => observer.disconnect();
  }, []);

  // Visão geral: a música encaixa acima da barra de controles, que fica sempre na tela. Medida,
  // porque a distância do rodapé muda com a largura e com a área segura do aparelho.
  const [dockInset, setDockInset] = useState(0);
  useEffect(() => {
    if (!isOverview) return;
    const update = () => {
      const dock = document.querySelector('[data-testid="stage-dock"]');
      const top = dock?.getBoundingClientRect().top;
      if (top) setDockInset(Math.max(0, window.innerHeight - top + DOCK_GAP_PX));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [isOverview]);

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
    setActiveBlock(0);
  }

  // Bloco que o mapa destaca: o que está um pouco abaixo do cabeçalho; no fim do conteúdo, o último.
  const [activeBlock, setActiveBlock] = useState(0);
  const arrangementRefs = useRef<(ArrangementViewHandle | null)[]>([]);
  function updateActiveBlock(container: HTMLDivElement, position: number, songIndex: number) {
    const view = arrangementRefs.current[songIndex];
    if (!view) return;
    const top = topBarHeightRef.current;
    const atEnd = container.scrollTop >= container.scrollHeight - container.clientHeight - 1;
    const movedIntoSong = container.scrollTop > (getStarts()[position] ?? 0) + 1;
    const line = container.getBoundingClientRect().top + top + (container.clientHeight - top) * ACTIVE_BLOCK_LINE;
    setActiveBlock(view.unitAt(atEnd && movedIntoSong ? Number.POSITIVE_INFINITY : line));
  }

  const onAutoScrollChangeRef = useRef(onAutoScrollChange);
  onAutoScrollChangeRef.current = onAutoScrollChange;
  const isAutoScrolling = isScrollEnabled && !isOverview && !isRoteiro;
  useEffect(() => {
    onAutoScrollChangeRef.current?.(isAutoScrolling);
    return () => onAutoScrollChangeRef.current?.(false);
  }, [isAutoScrolling]);

  useAutoScroll({
    containerRef: contentRef,
    isEnabled: isAutoScrolling,
    speedPxPerSecond: multiplierToPxPerSecond(scrollSpeeds[activeIndex] ?? DEFAULT_SCROLL_SPEED_MULTIPLIER),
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

  // Toque na cifra à espera de um possível segundo toque.
  const pendingTap = useRef<{ time: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  function cancelPendingTap() {
    if (pendingTap.current) clearTimeout(pendingTap.current.timer);
    pendingTap.current = null;
  }
  useEffect(() => cancelPendingTap, [layoutMode, view]);

  function setPlayback(enabled: boolean) {
    cancelPendingTap();
    setStoppedAt(null);
    setIsScrollEnabled(enabled);
  }
  function togglePlayback() {
    setPlayback(!isScrollEnabled);
  }

  // Toques na cifra: um liga e pausa; dois na metade direita aceleram e, na esquerda, reduzem. O
  // toque simples só vale depois do tempo do segundo, para os dois toques não pausarem a rolagem no
  // meio do caminho. Botões (minimizar bloco, etc.) ficam com a própria ação, e o toque que só fecha
  // as Configurações não conta.
  const wasPopoverOpen = useRef(false);
  function onContentClick(event: React.MouseEvent<HTMLDivElement>) {
    if (wasPopoverOpen.current) return;
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select, label, [role="button"]')) return;
    // No roteiro não há rolagem automática: o toque mostra ou esconde as configurações.
    if (isRoteiro) {
      if (controls.hidden) controls.show();
      else controls.hide();
      return;
    }
    const { clientX: x, clientY: y, timeStamp: time } = event;
    const previous = pendingTap.current;
    cancelPendingTap();
    if (
      previous &&
      time - previous.time <= DOUBLE_TAP_MS &&
      Math.hypot(x - previous.x, y - previous.y) <= DOUBLE_TAP_DISTANCE_PX
    ) {
      const { left, width } = event.currentTarget.getBoundingClientRect();
      changeCurrentScrollSpeed(x >= left + width / 2 ? 1 : -1);
      return;
    }
    // O que o toque pede é decidido agora: se a rolagem parar sozinha durante a espera, não religa.
    const next = !isScrollEnabled;
    pendingTap.current = { time, x, y, timer: setTimeout(() => setPlayback(next), DOUBLE_TAP_MS) };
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

  // Trocar o que se mostra muda o conteúdo: volta pra música atual.
  const previousView = useRef(view);
  useLayoutEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    setIsScrollEnabled(false);
    setStoppedAt(null);
    if (isOverview) setScreenIndex(screenOfSong(screens, currentIndexRef.current));
    else if (view !== "roteiro") scrollToSong(currentIndexRef.current);
    else if (contentRef.current) {
      const position = flowRef.current.findIndex((entry) => entry.songIndex === currentIndexRef.current);
      contentRef.current.scrollTop = getStarts()[position] ?? 0;
      const entry = flowRef.current[position];
      setCurrentItem(entry?.kind === "item" ? entry.unit : null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const scrollBeforeOverview = useRef<{ songIndex: number; scrollTop: number } | null>(null);
  function changeLayout(next: StageLayoutMode) {
    // Antes de a rolagem sair da tela.
    if (next === "overview" && contentRef.current) {
      scrollBeforeOverview.current = { songIndex: currentIndexRef.current, scrollTop: contentRef.current.scrollTop };
    }
    setLayoutMode(next);
  }

  // Trocar de layout mantém a música: rolagem → visão geral abre na tela dela; visão geral → rolagem rola até ela.
  const previousLayout = useRef(layoutMode);
  useLayoutEffect(() => {
    if (previousLayout.current === layoutMode) return;
    previousLayout.current = layoutMode;
    setIsScrollEnabled(false);
    setStoppedAt(null);
    if (layoutMode === "overview") setScreenIndex(screenOfSong(screens, currentIndexRef.current));
    else {
      scrollToSong(overviewSongRef.current);
      // Na mesma música de onde saiu, volta também ao ponto em que estava.
      const saved = scrollBeforeOverview.current;
      if (saved && saved.songIndex === overviewSongRef.current && contentRef.current) {
        contentRef.current.scrollTop = saved.scrollTop;
      }
    }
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
        updateActiveBlock(container, position, entry.songIndex);
      } else {
        setCurrentIndex(nearestSongIndex(current, position));
        setCurrentItem(entry.unit);
      }
    };
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOverview]);

  // Teclado e pedal: trocam de música (de tela, na visão geral); + e − mudam a velocidade; Espaço e
  // Enter ligam e pausam. Ver useStageKeyboard.
  useStageKeyboard({
    // No roteiro, como na visão geral, não há velocidade nem play.
    layout: isOverview || isRoteiro ? "overview" : "scroll",
    onSong: (delta) => {
      const page = contentRef.current;
      if (isRoteiro) page?.scrollBy?.({ top: delta * page.clientHeight * ROTEIRO_PAGE, behavior: "smooth" });
      else if (isOverview) goScreen(delta);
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
  // No roteiro sempre há um item no cabeçalho, inclusive antes da primeira rolagem.
  const topItem = currentItem ?? (isRoteiro ? (roteiro?.[0]?.unit ?? null) : null);
  const activeItems: ClientServiceUnit[] | null =
    isOverview ? (screen?.kind === "items" ? screen.units : null) : topItem ? [topItem] : null;

  // Cabeçalho: música (posição, título e mapa) ou item(ns) do roteiro (tipo · título
  // e, na segunda linha, responsável · duração — a altura nunca muda).
  let indexLabel: string | null = `${activeIndex + 1}/${units.length}`;
  let title = units[activeIndex] ? songDisplayTitle(units[activeIndex]) : "";
  let headerMap: React.ReactNode =
    currentArrangement?.units && currentArrangement.units.length > 0 ? (
      <SongMap
        fit
        fitLarge
        units={currentArrangement.units}
        activeIndex={isOverview ? undefined : activeBlock}
      />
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

  // No roteiro as configurações somem sozinhas (o texto ganha a tela) e um toque as traz de volta.
  // Na visão geral os controles ficam: tocar na metade esquerda volta e na direita avança.
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const controls = useAutoHide(isRoteiro && !isConfigOpen);
  function onOverviewClick(event: React.MouseEvent<HTMLDivElement>) {
    if (wasPopoverOpen.current) return;
    if ((event.target as HTMLElement).closest('button, a, [role="button"]')) return;
    goScreen(event.clientX < window.innerWidth / 2 ? -1 : 1);
  }
  function rememberPopover() {
    wasPopoverOpen.current = !!document.querySelector("[data-radix-popper-content-wrapper]");
  }

  return (
    // Visual claro por enquanto — o tratamento escuro fica pra quando o
    // design system tratar dark mode em todas as telas, não só aqui.
    <RoteiroTimesContext.Provider value={times}>
    <div className="fixed inset-0 h-dvh bg-background flex flex-col">
      {isOverview ? (
        screen && (
          <div data-testid="stage-overview" onPointerDownCapture={rememberPopover} onClick={onOverviewClick}>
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
            bottomInset={dockInset}
            onFit={setOverviewFit}
            onSwipe={goScreen}
          />
          </div>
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
          onPointerDownCapture={rememberPopover}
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
                      fontSize={isRoteiro ? roteiroFontSize : fontSize}
                      reading={isRoteiro}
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
                    <ArrangementView
                      ref={(view) => {
                        arrangementRefs.current[entry.songIndex] = view;
                      }}
                      arrangement={arrangement}
                      collapsible
                    />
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
          className="pointer-events-none fixed inset-0 z-[55] animate-in border-4 border-secondary fade-in duration-(--motion-appear)"
        />
      )}

      <div role="status" className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
        {speedNotice && (
          <span className="animate-motion-appear rounded-2xl border border-border bg-background/90 px-6 py-3 font-display text-4xl font-semibold tabular-nums shadow-md backdrop-blur-sm">
            {formatScrollSpeedMultiplier(speedNotice.speed)}
          </span>
        )}
      </div>

      {!isOverview && !isRoteiro && !isScrollEnabled && stoppedAt !== null && (
        <Button
          type="button"
          variant="floating"
          size="float-label"
          onClick={togglePlayback}
          // 60px acima da barra de controles (altura dela mais um respiro).
          className="fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.75rem)] left-1/2 z-40 -translate-x-1/2 animate-motion-rise sm:bottom-[calc(max(2rem,env(safe-area-inset-bottom))+3.75rem)]"
        >
          <Play aria-hidden />
          Toque para continuar
        </Button>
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
          layoutMode={isOverview ? "overview" : "scroll"}
          onLayoutModeChange={changeLayout}
          controlsHidden={controls.hidden}
          onActivity={controls.show}
          onConfigOpenChange={setIsConfigOpen}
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
          fontSize={isRoteiro ? roteiroFontSize : fontSize}
          onFontSizeChange={isRoteiro ? setRoteiroFontSize : setFontSize}
          view={view}
          onViewChange={changeView}
          hasSongs={hasSongs}
          isScrollEnabled={isScrollEnabled}
          scrollSpeedMultiplier={scrollSpeeds[activeIndex] ?? DEFAULT_SCROLL_SPEED_MULTIPLIER}
          onTogglePlayback={togglePlayback}
          onSlower={() => changeCurrentScrollSpeed(-1)}
          onFaster={() => changeCurrentScrollSpeed(1)}
          onExit={() => requestStageModeExit(() => onExit(activeIndex, transposes))}
        />
      </SongConfigProvider>
    </div>
    </RoteiroTimesContext.Provider>
  );
}
