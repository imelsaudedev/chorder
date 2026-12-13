"use client"

import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { SEGMENT_ITEM, SEGMENT_PILL, SEGMENT_TRACK } from "@/components/ui/segmented"
import { toggleVariants } from "@/components/ui/toggle"
import { SlidingIndicator, useSlidingIndicator } from "@/components/ui/sliding-indicator"

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & { segmented?: boolean }
>({
  size: "default",
  variant: "default",
})

function ToggleGroup({
  className,
  variant,
  size,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  // Só na escolha única há um indicador para deslizar.
  const { ref, box } = useSlidingIndicator('[data-state="on"]', props.type === "single")
  // Escolha única é um seletor segmentado: sempre há uma opção marcada. O Radix desmarca ao clicar na já marcada
  // e avisa com "" — isso quebrava quem converte o valor (colunas viravam NaN, o modo ficava vazio). Ignora.
  const rootProps =
    props.type === "single"
      ? { ...props, onValueChange: (value: string) => value !== "" && props.onValueChange?.(value) }
      : props
  return (
    <ToggleGroupPrimitive.Root
      ref={ref}
      data-indicator={box ? "" : undefined}
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      className={cn(
        "group/toggle-group relative flex w-fit items-center rounded-md data-[variant=outline]:shadow-xs",
        // Escolha única tem o desenho de seletor segmentado.
        props.type === "single" && SEGMENT_TRACK,
        className
      )}
      {...rootProps}
    >
      <SlidingIndicator box={box} className={SEGMENT_PILL} />
      <ToggleGroupContext.Provider value={{ variant, size, segmented: props.type === "single" }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> &
  VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      className={cn(
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        "min-w-0 flex-1 shrink-0 rounded-none shadow-none first:rounded-l-md last:rounded-r-md focus:z-10 focus-visible:z-10 data-[variant=outline]:border-l-0 data-[variant=outline]:first:border-l",
        "relative",
        context.segmented && [
          SEGMENT_ITEM,
          // Largura mínima igual à altura: opção só com ícone fica quadrada; com texto, a do texto.
          "min-w-9 flex-none data-[size=sm]:min-w-8 data-[size=lg]:min-w-10",
          "first:rounded-l-md last:rounded-r-md data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm",
          // Com o indicador deslizante, a pílula é dele.
          "group-data-[indicator]/toggle-group:data-[state=on]:!bg-transparent group-data-[indicator]/toggle-group:data-[state=on]:shadow-none",
        ],
        className
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
}

export { ToggleGroup, ToggleGroupItem }
