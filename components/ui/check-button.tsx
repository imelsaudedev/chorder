"use client"

import * as React from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

type CheckButtonProps = Omit<React.ComponentProps<"button">, "color"> & {
  checked: boolean
  /** Tom escuro do fundo em que a caixa fica (ex.: a cor da função): é o fundo da caixa quando marcada. */
  color?: string
}

/**
 * Caixa de marcar "feito" para linhas e cartões. Branca, com a borda do fundo em que está; ao marcar, vira um tom mais escuro do fundo em que
 * está (`color`, ou `muted` sem cor) e mostra o ✓ (cinza bem claro quando desabilitada, só para ler). A caixa tem 24px, a altura da etiqueta de tipo. Alvo de toque de 32px com a caixa de 24px dentro.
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
        "group/check grid size-8 shrink-0 cursor-pointer place-items-center disabled:pointer-events-none disabled:cursor-default rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        style={{
          // A borda segue a do cartão (`color` a 30%); marcada, a caixa escurece (45%).
          ...(color ? { borderColor: `color-mix(in srgb, ${color} 30%, var(--background))` } : undefined),
          ...(checked
            ? { backgroundColor: color ? `color-mix(in srgb, ${color} 45%, var(--background))` : "var(--muted)" }
            : undefined),
          ...style,
        }}
        className={cn(
          "grid size-6 place-items-center rounded border transition-colors duration-(--motion-swap)",
          checked ? (props.disabled ? "text-neutral-300" : "text-foreground") : "border-border bg-background group-hover/check:bg-surface-subtle"
        )}
      >
        {checked && <Check className="size-4" strokeWidth={3} />}
      </span>
    </button>
  )
}

export { CheckButton }
