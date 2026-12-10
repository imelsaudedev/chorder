"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

/** Elemento de uma tarefa na aba Mídia (`TaskLine`): a central rola até ele e o destaca. */
export const taskSelector = (ref: string) => `[data-media-task="${CSS.escape(ref)}"]`;

type ConversationsContextValue = {
  /** A pessoa usa a central (Mídia ou Admin, numa liturgia da igreja). */
  enabled: boolean;
  slug: string | null;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  /** Conversa aberta no painel (null = a lista). */
  openRef: string | null;
  setOpenRef: (ref: string | null) => void;
  /** Abre o painel já numa conversa (o balão da tarefa faz isso quando o painel está aberto). */
  openInPanel: (ref: string) => void;
  /** Vai até a tarefa na aba Mídia (troca de aba se preciso) e a destaca. */
  goToTask: (ref: string) => void;
  /** Destaca a tarefa enquanto o mouse está sobre a conversa na lista (null apaga). */
  highlightTask: (ref: string | null) => void;
};

const OFF: ConversationsContextValue = {
  enabled: false,
  slug: null,
  panelOpen: false,
  setPanelOpen: () => {},
  openRef: null,
  setOpenRef: () => {},
  openInPanel: () => {},
  goToTask: () => {},
  highlightTask: () => {},
};

const ConversationsContext = createContext<ConversationsContextValue>(OFF);

/** Sem provedor (testes, histórias, outras páginas) a central não existe. */
export const useConversationsPanel = () => useContext(ConversationsContext);

const HIGHLIGHT = ["ring-2", "ring-secondary"];

/** Espera a tarefa aparecer (a aba Mídia pode estar montando ou carregando) e rola até ela, com o destaque. */
function revealTask(ref: string) {
  const started = Date.now();
  const tryReveal = () => {
    const el = document.querySelector<HTMLElement>(taskSelector(ref));
    if (!el) {
      if (Date.now() - started < 4000) setTimeout(tryReveal, 100);
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("scroll-target-flash");
    void el.offsetWidth; // reinicia a animação
    el.classList.add("scroll-target-flash");
  };
  requestAnimationFrame(tryReveal);
}

/**
 * Central de conversas da liturgia: estado do painel e a ponte entre ele e a tela (abrir conversa, ir até a
 * tarefa). Fica no `ClientPage`, em volta do cabeçalho, das abas e do painel.
 */
export default function ConversationsProvider({
  enabled,
  slug,
  showMediaTab,
  children,
}: {
  enabled: boolean;
  slug: string | null;
  /** Troca para a aba Mídia (a tarefa só existe lá). */
  showMediaTab: () => void;
  children: React.ReactNode;
}) {
  const [panelOpen, setPanelOpenState] = useState(false);
  const [openRef, setOpenRef] = useState<string | null>(null);

  const setPanelOpen = useCallback((open: boolean) => {
    setPanelOpenState(open);
    if (!open) setOpenRef(null);
  }, []);

  const openInPanel = useCallback((ref: string) => {
    setPanelOpenState(true);
    setOpenRef(ref);
  }, []);

  const goToTask = useCallback(
    (ref: string) => {
      showMediaTab();
      revealTask(ref);
    },
    [showMediaTab]
  );

  const highlightTask = useCallback((ref: string | null) => {
    document.querySelectorAll<HTMLElement>("[data-media-task]").forEach((el) => el.classList.remove(...HIGHLIGHT));
    if (ref) document.querySelector<HTMLElement>(taskSelector(ref))?.classList.add(...HIGHLIGHT);
  }, []);

  const value = useMemo<ConversationsContextValue>(
    () =>
      enabled
        ? { enabled, slug, panelOpen, setPanelOpen, openRef, setOpenRef, openInPanel, goToTask, highlightTask }
        : OFF,
    [enabled, slug, panelOpen, setPanelOpen, openRef, openInPanel, goToTask, highlightTask]
  );

  return <ConversationsContext.Provider value={value}>{children}</ConversationsContext.Provider>;
}
