"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

type TogglePillProps = Omit<React.ComponentProps<"button">, "color"> & {
  /** Marcada. Em escolha única use `role="radio"` (vira `aria-checked`); em múltipla, o padrão (`aria-pressed`). */
  pressed: boolean
  /** Cor de quem a pílula representa (ex.: função da mídia): vira uma bolinha e tinge a pílula marcada. */
  color?: string
}

/**
 * Pílula de filtro e de escolha, com marca por opção (várias podem estar marcadas). Mesmo desenho dos seletores
 * da barra de filtros (`Button variant="soft" size="sm"`, fundo cinza semitransparente), mas com cantos de
 * `rounded-md` e a cor própria quando marcada. Sem laranja nem preto para marcar (`--accent` é destaque raro).
 * Quem escolhe só uma opção entre poucas e sem cor continua no `ToggleGroup` segmentado.
 */
function TogglePill({ pressed, color, className, style, children, ...props }: TogglePillProps) {
  const state = props.role === "radio" ? { "aria-checked": pressed } : { "aria-pressed": pressed }
  return (
    <button
      type="button"
      data-slot="toggle-pill"
      data-state={pressed ? "on" : "off"}
      {...state}
      {...props}
      style={{
        ...(pressed && color
          ? {
              backgroundColor: `color-mix(in srgb, ${color} 20%, var(--background))`,
              boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 55%, var(--background))`,
            }
          : undefined),
        ...style,
      }}
      className={cn(
        "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium text-foreground outline-none transition-[color,background-color,box-shadow] duration-(--motion-swap) focus-visible:ring-[3px] focus-visible:ring-ring/50",
        pressed ? (color ? "" : "bg-secondary/10 text-secondary") : "bg-muted/[.22] hover:bg-muted/[.38]",
        className
      )}
    >
      {color && (
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      )}
      {children}
    </button>
  )
}

export { TogglePill }
