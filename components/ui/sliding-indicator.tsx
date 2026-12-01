"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

type Box = { x: number; y: number; width: number; height: number }

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

/**
 * Movimento "Deslizar": mede o item marcado (`selector`) dentro do contêiner para um indicador andar
 * até ele. O contêiner precisa ser `relative` e receber `ref`. Sem medida (nada marcado, sem layout),
 * `box` é nulo e quem usa mantém o destaque no próprio item.
 */
export function useSlidingIndicator(selector: string, enabled = true) {
  const [node, ref] = React.useState<HTMLElement | null>(null)
  const [box, setBox] = React.useState<Box | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!node || !enabled) {
      setBox(null)
      return
    }
    const update = () => {
      const item = node.querySelector<HTMLElement>(selector)
      if (!item || !item.offsetWidth) return setBox(null)
      const next = { x: item.offsetLeft, y: item.offsetTop, width: item.offsetWidth, height: item.offsetHeight }
      setBox((prev) =>
        prev && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height
          ? prev
          : next
      )
    }
    update()
    const mutations = new MutationObserver(update)
    mutations.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state", "aria-current", "aria-pressed"] })
    const resizes = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null
    resizes?.observe(node)
    return () => {
      mutations.disconnect()
      resizes?.disconnect()
    }
  }, [node, selector, enabled])

  return { ref, box }
}

export function SlidingIndicator({ box, className }: { box: Box | null; className?: string }) {
  if (!box) return null
  return (
    <span
      aria-hidden
      data-slot="sliding-indicator"
      className={cn(
        "pointer-events-none absolute left-0 top-0 transition-[translate,width,height] duration-(--motion-slide) ease-motion-spring",
        className
      )}
      style={{ translate: `${box.x}px ${box.y}px`, width: box.width, height: box.height }}
    />
  )
}
