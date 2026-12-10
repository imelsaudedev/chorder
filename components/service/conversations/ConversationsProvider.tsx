"use client";

import { MEDIA_TASK, type ConversationKind } from "@/lib/conversation-kinds";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

/** Elemento de uma tarefa na aba Mídia (`TaskLine`): a central rola até ele e o destaca. */
export const taskSelector = (ref: string) => `[data-media-task="${CSS.escape(ref)}"]`;

/** Uma conversa: tipo + referência dentro do tipo (`lib/conversation-kinds.ts`). */
export type ConversationId = { kind: ConversationKind; ref: string };

/** Onde fica, na página, aquilo de que a conversa trata (para rolar até lá e destacar). */
function selectorOf({ kind, ref }: ConversationId): string | null {
  return kind === MEDIA_TASK ? taskSelector(ref) : null;
}

/** Todos os elementos que a central pode destacar. */
const HIGHLIGHTABLE = "[data-media-task]";

type ConversationsContextValue = {
  /** A pessoa usa a central (Mídia ou Admin, numa liturgia da igreja). */
  enabled: boolean;
  slug: string | null;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  /** Conversa aberta no painel (null = a lista). */
  open: ConversationId | null;
  setOpen: (id: ConversationId | null) => void;
  /** Abre o painel já numa conversa (o atalho "Abrir na central" do balão). */
  openInPanel: (id: ConversationId) => void;
  /** Vai até aquilo de que a conversa trata (a tarefa, na aba Mídia, trocando de aba se preciso) e o destaca. */
  goTo: (id: ConversationId) => void;
  /** Destaca aquilo de que a conversa trata enquanto o mouse está sobre ela na lista (null apaga). */
  highlight: (id: ConversationId | null) => void;
};

const OFF: ConversationsContextValue = {
  enabled: false,
  slug: null,
  panelOpen: false,
  setPanelOpen: () => {},
  open: null,
  setOpen: () => {},
  openInPanel: () => {},
  goTo: () => {},
  highlight: () => {},
};

const ConversationsContext = createContext<ConversationsContextValue>(OFF);

/** Sem provedor (testes, histórias, outras páginas) a central não existe. */
export const useConversationsPanel = () => useContext(ConversationsContext);

const HIGHLIGHT = ["ring-2", "ring-secondary"];

/** Espera o elemento aparecer (a aba pode estar montando ou carregando) e rola até ele, com o destaque. */
function reveal(selector: string) {
  const started = Date.now();
  const tryReveal = () => {
    const el = document.querySelector<HTMLElement>(selector);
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
  const [open, setOpen] = useState<ConversationId | null>(null);

  const setPanelOpen = useCallback((value: boolean) => {
    setPanelOpenState(value);
    if (!value) setOpen(null);
  }, []);

  const openInPanel = useCallback((id: ConversationId) => {
    setPanelOpenState(true);
    setOpen(id);
  }, []);

  const goTo = useCallback(
    (id: ConversationId) => {
      const selector = selectorOf(id);
      if (!selector) return;
      if (id.kind === MEDIA_TASK) showMediaTab();
      reveal(selector);
    },
    [showMediaTab]
  );

  const highlight = useCallback((id: ConversationId | null) => {
    document.querySelectorAll<HTMLElement>(HIGHLIGHTABLE).forEach((el) => el.classList.remove(...HIGHLIGHT));
    const selector = id && selectorOf(id);
    if (selector) document.querySelector<HTMLElement>(selector)?.classList.add(...HIGHLIGHT);
  }, []);

  const value = useMemo<ConversationsContextValue>(
    () => (enabled ? { enabled, slug, panelOpen, setPanelOpen, open, setOpen, openInPanel, goTo, highlight } : OFF),
    [enabled, slug, panelOpen, setPanelOpen, open, openInPanel, goTo, highlight]
  );

  return <ConversationsContext.Provider value={value}>{children}</ConversationsContext.Provider>;
}
