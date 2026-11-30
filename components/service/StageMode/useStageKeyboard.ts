"use client";

import { useEffect, useRef } from "react";

export type StageKeyboardHandlers = {
  layout: "scroll" | "overview";
  /** Troca de música (na visão geral, de tela): -1 anterior, 1 próxima. */
  onSong: (delta: -1 | 1) => void;
  /** Velocidade da rolagem automática (só no layout de rolagem): -1 mais devagar, 1 mais rápida. */
  onSpeed: (direction: -1 | 1) => void;
  /** Liga ou pausa a rolagem automática (só no layout de rolagem). */
  onTogglePlayback: () => void;
};

/** Teclas dentro destes elementos são deles (campos, janelas, menus), não atalhos do Palco. */
const IGNORED_TARGETS = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [data-radix-popper-content-wrapper]';
/** Com um destes em foco, Espaço e Enter já o acionam: o Palco não age junto. */
const ACTIVATABLE_TARGETS = 'button, a, [role="button"], [role="switch"], [role="radio"]';

/** Pares que um pedal Bluetooth de dois botões pode mandar, conforme o modo dele. */
const PREVIOUS_KEYS = ["ArrowUp", "ArrowLeft", "PageUp"];
const NEXT_KEYS = ["ArrowDown", "ArrowRight", "PageDown"];

/**
 * Atalhos de teclado do Palco (teclado e pedal Bluetooth):
 * - ↑ ← PageUp: música anterior; ↓ → PageDown: próxima (na visão geral, tela anterior / próxima);
 * - + / −: rolagem automática mais rápida / mais devagar;
 * - Espaço ou Enter: liga e pausa a rolagem automática.
 * Velocidade e play só existem no layout de rolagem.
 */
export function useStageKeyboard(handlers: StageKeyboardHandlers) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const { key } = event;
      // Em muitos teclados o "+" sai com Shift.
      const faster = key === "+" || key === "=";
      const slower = key === "-" || key === "_";
      if (event.shiftKey && !faster && !slower) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(IGNORED_TARGETS)) return;
      const { layout, onSong, onSpeed, onTogglePlayback } = ref.current;
      const isScroll = layout === "scroll";

      if (PREVIOUS_KEYS.includes(key) || NEXT_KEYS.includes(key)) {
        // Pedal segurado repete a tecla: uma pisada, uma música.
        if (!event.repeat) onSong(NEXT_KEYS.includes(key) ? 1 : -1);
      } else if (isScroll && (faster || slower)) {
        onSpeed(faster ? 1 : -1);
      } else if (isScroll && (key === " " || key === "Enter")) {
        if (target?.closest?.(ACTIVATABLE_TARGETS)) return;
        if (!event.repeat) onTogglePlayback();
      } else {
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
