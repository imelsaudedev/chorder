/**
 * Seletor segmentado: o desenho único de "escolher uma opção" fora das abas (`ToggleGroup` de escolha
 * única e o seletor de tom). Trilho cinza e pílula branca, como as abas; sem laranja nem preto.
 */
export const SEGMENT_TRACK = "gap-0.5 rounded-lg bg-muted/50 p-[3px]"
// O fundo do hover entra e sai esmaecendo (`--motion-swap`).
export const SEGMENT_HOVER = "transition-[color,background-color,box-shadow,scale] duration-(--motion-swap) hover:bg-background/60"
export const SEGMENT_ITEM = `rounded-md border-0 bg-transparent text-foreground shadow-none hover:text-foreground ${SEGMENT_HOVER}`
export const SEGMENT_PILL = "rounded-md bg-background shadow-sm dark:border dark:border-input"
export const SEGMENT_ON = "bg-background shadow-sm hover:bg-background dark:border dark:border-input"
