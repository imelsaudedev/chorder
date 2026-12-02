/** Paleta fixa de função (hex): o `Tag` calcula o tom claro/escuro a partir daqui. */
export const MEDIA_FUNCTION_PALETTE = [
  "#3b82f6", // azul
  "#10b981", // verde
  "#f59e0b", // âmbar
  "#ec4899", // rosa
  "#8b5cf6", // violeta
  "#6b7280", // cinza
] as const;

export const MEDIA_COLOR_NAMES: Record<(typeof MEDIA_FUNCTION_PALETTE)[number], string> = {
  "#3b82f6": "Azul",
  "#10b981": "Verde",
  "#f59e0b": "Âmbar",
  "#ec4899": "Rosa",
  "#8b5cf6": "Violeta",
  "#6b7280": "Cinza",
};
