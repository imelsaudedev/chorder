import { useEffect, useLayoutEffect, useRef, useState } from "react";

// useLayoutEffect avisa quando renderiza no servidor (React 18); lá, useEffect (não roda) basta.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** As larguras somadas, com os vãos, cabem no espaço? */
export function fitsOneLine(widths: number[], gap: number, available: number): boolean {
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  return total <= available;
}

/** Vão entre os itens em linha (o `gap-4`). */
const LINE_GAP = 16;

/**
 * Diz se os filhos diretos do elemento cabem todos numa linha. O CSS sozinho só sabe quebrar aos
 * poucos (2 + 1); aqui é tudo numa linha ou um por linha. Mede de novo quando o espaço ou o
 * conteúdo mudam (girar o aparelho, fonte carregando, nome editado).
 */
export function useFitsOneLine<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [fits, setFits] = useState(false);

  function measure() {
    const el = ref.current;
    if (!el) return;
    const widths = Array.from(el.children, (child) => (child as HTMLElement).offsetWidth);
    // Sem layout (testes) as medidas são zero: fica empilhado.
    setFits(el.clientWidth > 0 && fitsOneLine(widths, LINE_GAP, el.clientWidth));
  }

  // A cada render, antes de pintar (setState com o mesmo valor não re-renderiza).
  useIsomorphicLayoutEffect(measure);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  });

  return [ref, fits] as const;
}
