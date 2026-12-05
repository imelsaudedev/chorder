"use client";

import { Button } from "@/components/ui/button";
import { createContext, MutableRefObject, useContext, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

// Gaveta de baixo do celular (editor de item). Com o teclado aberto sobra pouca
// tela, então ali:
// - nenhum campo pega o foco sozinho ao abrir (o teclado só sobe com um toque);
// - textos longos (descrição, notas, texto da leitura) abrem numa tela de foco
//   que ocupa a gaveta inteira, logo acima do teclado (`FocusTextField`).
// Fora da gaveta (painel do desktop, gaveta lateral do tablet, testes) não há
// provedor e os formulários seguem como sempre.

type CompactDrawerValue = {
  /** Quem estiver numa tela de foco registra aqui como fechá-la: o Esc fecha a tela de foco, não a gaveta. */
  escapeRef: MutableRefObject<(() => void) | null>;
};

const CompactDrawerContext = createContext<CompactDrawerValue | null>(null);

export const CompactDrawerProvider = CompactDrawerContext.Provider;

export function useCompactDrawer() {
  return useContext(CompactDrawerContext);
}

/** Marca a área rolável do formulário, para `revealFocused` achar onde rolar. */
export const DRAWER_SCROLL_ATTR = "data-drawer-scroll";

// Rola a área do formulário (e só ela, nunca a página) até o campo em foco
// ficar visível, com uma folga. Sem o ajuste automático do vaul, é o que
// mantém o campo acima do teclado quando ele abre ou quando o foco muda.
export function revealFocused(margin = 16) {
  const el = document.activeElement as HTMLElement | null;
  const scroller = el?.closest<HTMLElement>(`[${DRAWER_SCROLL_ATTR}]`);
  if (!el || !scroller) return;
  const area = scroller.getBoundingClientRect();
  const field = el.getBoundingClientRect();
  if (field.bottom > area.bottom - margin) {
    scroller.scrollTop += field.bottom - area.bottom + margin;
  } else if (field.top < area.top + margin) {
    scroller.scrollTop -= area.top + margin - field.top;
  }
}

// Texto longo na gaveta do celular: no formulário aparece só uma prévia (até 4
// linhas); tocar abre a tela de foco, com o campo ocupando toda a altura que
// sobra acima do teclado. A tela de foco é uma camada sobre a própria gaveta
// (`absolute inset-0`: o bloco de referência é o conteúdo da gaveta, que é
// `fixed`), não um portal: o vaul bloqueia eventos fora dela.
export function FocusTextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const ctx = useCompactDrawer();
  const id = useId();
  const [open, setOpen] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLButtonElement>(null);

  function openEditor() {
    // O foco tem de acontecer dentro do toque, senão o iPhone não abre o
    // teclado: renderiza a camada na hora e foca o campo em seguida.
    flushSync(() => setOpen(true));
    const area = areaRef.current;
    if (!area) return;
    area.focus({ preventScroll: true });
    const end = area.value.length;
    area.setSelectionRange(end, end);
  }

  function close() {
    setOpen(false);
    // Devolver o foco à prévia também recolhe o teclado.
    requestAnimationFrame(() => previewRef.current?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    if (!open || !ctx) return;
    const escapeRef = ctx.escapeRef;
    escapeRef.current = close;
    return () => {
      if (escapeRef.current === close) escapeRef.current = null;
    };
    // `close` só usa refs e o setter do estado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ctx]);

  const filled = value.trim() !== "";

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span id={`${id}-label`} className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <button
          ref={previewRef}
          type="button"
          onClick={openEditor}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-preview`}
          className="min-h-24 w-full cursor-pointer rounded-md border border-input bg-transparent px-3 py-2 text-left text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
        >
          <span
            id={`${id}-preview`}
            className={`line-clamp-4 whitespace-pre-wrap break-words ${filled ? "" : "text-muted-foreground"}`}
          >
            {filled ? value : placeholder ?? "Toque para escrever"}
          </span>
        </button>
      </div>

      {open && (
        <div
          data-vaul-no-drag
          role="group"
          aria-labelledby={`${id}-focus-label`}
          className="absolute inset-0 z-20 flex flex-col rounded-[inherit] bg-background"
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border py-1 pl-4 pr-2">
            <span id={`${id}-focus-label`} className="flex-1 truncate text-sm font-semibold">
              {label}
            </span>
            <Button type="button" onClick={close} className="h-11 px-4">
              Pronto
            </Button>
          </div>
          <textarea
            ref={areaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-labelledby={`${id}-focus-label`}
            className="min-h-0 w-full flex-1 resize-none bg-transparent px-4 py-3 text-base outline-none placeholder:text-muted-foreground"
          />
        </div>
      )}
    </>
  );
}
