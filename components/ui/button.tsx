import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all duration-(--motion-press) ease-motion-out active:scale-(--motion-press-scale) cursor-pointer disabled:pointer-events-none disabled:opacity-50 disabled:cursor-default [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        // sem contorno, fundo cinza-azulado semitransparente (seletores, ordenação, ícones de barra de filtros)
        soft:
          "bg-muted/[.22] text-foreground hover:bg-muted/[.38]",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
        // Flutuante secundário: superfície com borda e realce neutro (o `outline` realça em laranja).
        floating: "border bg-background text-foreground shadow-lg hover:bg-surface-subtle",
        // Flutuante discreto, com a semitransparência da barra de navegação (voltar ao topo).
        "floating-subtle":
          "border border-border/50 bg-background/80 text-foreground shadow-md backdrop-blur-lg hover:bg-surface-subtle",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        // Flutuantes: alvo de toque grande e sombra forte; encolhem em telas baixas (celular deitado).
        float: "size-12 rounded-full shadow-lg [&_svg:not([class*='size-'])]:size-5 [@media(max-height:500px)]:size-11",
        "float-label": "h-12 rounded-full px-6 shadow-lg has-[>svg]:px-6 [@media(max-height:500px)]:h-11",
        "float-sm": "size-11 rounded-full [&_svg:not([class*='size-'])]:size-5",
        pill: "h-12 w-28 rounded-full text-base shadow-lg [&_svg:not([class*='size-'])]:size-5 [@media(max-height:500px)]:h-11 [@media(max-height:500px)]:w-24",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
