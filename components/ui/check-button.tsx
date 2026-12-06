"use client"

import * as React from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

type CheckButtonProps = Omit<React.ComponentProps<"button">, "color"> & {
  checked: boolean
  /** Cor do fundo em que a caixa está (ex.: a função da mídia): tinge a borda e é o preenchimento ao marcar. */
  color?: string
  /**
   * `md` (padrão): caixa de 22px num alvo de 32px. `sm`: caixa de 16px, o tamanho de um checkbox comum, para linhas
   * de texto de 14px (ex.: tarefas da Mídia); o alvo de toque continua de 32px, numa área invisível em volta que
   * não ocupa espaço no layout.
   */
  size?: "md" | "sm"
}

/**
 * Caixa de marcar "feito" para linhas e cartões, com o comportamento comum de checkbox: desmarcada é uma caixa
 * branca com borda bem visível (que escurece no hover); marcada é **preenchida** (`color`, ou `secondary` sem cor)
 * com o ✓ branco; o foco por teclado mostra anel; desabilitada perde opacidade. Alvo de toque de 32px com a caixa de
 * 22px dentro (`md`): a altura da etiqueta de tipo (24px) menos a borda dela, para a caixa não passar do botão. `sm`:
 * caixa de 16px, mesmo alvo de 32px.
 */
function CheckButton({ checked, color, size = "md", className, style, ...props }: CheckButtonProps) {
  const sm = size === "sm"
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      data-slot="check-button"
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        "group/check grid shrink-0 cursor-pointer place-items-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-default disabled:opacity-50",
        sm ? "relative size-4 rounded-[4px] before:absolute before:-inset-2 before:content-['']" : "size-8 rounded-md",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        style={{
          ...(color
            ? {
                borderColor: `color-mix(in srgb, ${color} ${checked ? 100 : 60}%, var(--background))`,
                ...(checked ? { backgroundColor: color } : undefined),
              }
            : undefined),
          ...style,
        }}
        className={cn(
          "grid place-items-center border transition-colors duration-(--motion-swap)",
          sm ? "size-4 rounded-[4px]" : "size-[22px] rounded-[5px]",
          checked
            ? cn("text-white", !color && "border-secondary bg-secondary")
            : cn("bg-background group-hover/check:bg-surface-subtle", !color && "border-foreground/40 group-hover/check:border-foreground/60")
        )}
      >
        {checked && <Check className={sm ? "size-3" : "size-3.5"} strokeWidth={3} />}
      </span>
    </button>
  )
}

export { CheckButton }
