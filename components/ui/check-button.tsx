"use client"

import * as React from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

type CheckButtonProps = Omit<React.ComponentProps<"button">, "color"> & {
  checked: boolean
  /** Cor do fundo em que a caixa está (ex.: a função da mídia): tinge a borda e é o preenchimento ao marcar. */
  color?: string
}

/**
 * Caixa de marcar "feito" para linhas e cartões, com o comportamento comum de checkbox: desmarcada é uma caixa
 * branca com borda bem visível (que escurece no hover); marcada é **preenchida** (`color`, ou `secondary` sem cor)
 * com o ✓ branco; o foco por teclado mostra anel; desabilitada perde opacidade. Alvo de toque de 32px com a caixa de
 * 22px dentro: a altura da etiqueta de tipo (24px) menos a borda dela, para a caixa não passar do botão.
 */
function CheckButton({ checked, color, className, style, ...props }: CheckButtonProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      data-slot="check-button"
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        "group/check grid size-8 shrink-0 cursor-pointer place-items-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-default disabled:opacity-50",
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
          "grid size-[22px] place-items-center rounded-[5px] border transition-colors duration-(--motion-swap)",
          checked
            ? cn("text-white", !color && "border-secondary bg-secondary")
            : cn("bg-background group-hover/check:bg-surface-subtle", !color && "border-foreground/40 group-hover/check:border-foreground/60")
        )}
      >
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  )
}

export { CheckButton }
