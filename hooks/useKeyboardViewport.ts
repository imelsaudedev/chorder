"use client";

import { useEffect, useState } from "react";

export type KeyboardViewport = {
  /** Altura da área visível (acima do teclado), em px CSS. */
  height: number;
  /** Quanto a área visível está deslocada do topo da página (o iOS a desloca ao focar campos). */
  offsetTop: number;
  /** Altura da página sem o teclado (viewport de layout). */
  layoutHeight: number;
};

// Diferença mínima entre a página e a área visível para considerar o teclado
// aberto: barras do navegador que aparecem e somem mudam a altura em bem menos.
const KEYBOARD_MIN_PX = 120;

// Acompanha a área visível da tela (`window.visualViewport`) e devolve as
// medidas enquanto o teclado do celular estiver aberto; `null` com o teclado
// fechado, sem suporte à API ou com zoom de pinça (aí a área encolhe sem
// teclado e não deve mexer em nada).
//
// Existe porque o `dvh` não encolhe com o teclado (iPhone e Chrome Android a
// partir da 108): uma gaveta medida em `dvh` passa por trás dele.
export function useKeyboardViewport(enabled = true): KeyboardViewport | null {
  const [state, setState] = useState<KeyboardViewport | null>(null);

  useEffect(() => {
    if (!enabled) {
      setState(null);
      return;
    }
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const layoutHeight = window.innerHeight;
        const open = vv.scale <= 1.01 && layoutHeight - vv.height > KEYBOARD_MIN_PX;
        setState((prev) => {
          if (!open) return prev === null ? prev : null;
          const next = { height: Math.round(vv.height), offsetTop: Math.round(vv.offsetTop), layoutHeight };
          if (
            prev &&
            prev.height === next.height &&
            prev.offsetTop === next.offsetTop &&
            prev.layoutHeight === next.layoutHeight
          ) {
            return prev;
          }
          return next;
        });
      });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [enabled]);

  return state;
}
