import { useEffect, useRef, useState } from "react";

/** O mesmo tempo de `--motion-slide` (app/globals.css). */
export const SLIDE_MS = 200;

/**
 * Para escolhas que redesenham muita coisa (vista e modo do Palco): o seletor marca na hora e o
 * indicador desliza com a tela livre; a mudança é aplicada quando ele chega. Aplicar antes deixava
 * o indicador parado enquanto as cifras eram redesenhadas.
 */
export function useAfterSlide<T>(value: T, onChange: (next: T) => void): [T, (next: T) => void] {
  const [picked, setPicked] = useState(value);
  useEffect(() => setPicked(value), [value]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function pick(next: T) {
    setPicked(next);
    // Escolhas seguidas: vale a última.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next), SLIDE_MS);
  }

  return [picked, pick];
}
