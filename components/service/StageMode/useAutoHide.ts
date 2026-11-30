import { useCallback, useEffect, useState } from "react";

export const AUTO_HIDE_MS = 3000;

/**
 * Controles que somem sozinhos: com `active`, ficam visíveis por `delayMs` e depois se escondem.
 * `show` traz de volta e reinicia o tempo; `hide` esconde na hora. Tab também traz de volta, para
 * quem navega pelo teclado. Sem `active`, estão sempre visíveis.
 */
export function useAutoHide(active: boolean, delayMs = AUTO_HIDE_MS) {
  const [hidden, setHidden] = useState(false);
  // Muda a cada `show`, para o tempo recomeçar.
  const [round, setRound] = useState(0);

  const show = useCallback(() => {
    setHidden(false);
    setRound((value) => value + 1);
  }, []);
  const hide = useCallback(() => setHidden(true), []);

  useEffect(() => {
    setHidden(false);
    if (!active) return;
    const timer = setTimeout(() => setHidden(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs, round]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") show();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, show]);

  return { hidden: active && hidden, show, hide };
}
