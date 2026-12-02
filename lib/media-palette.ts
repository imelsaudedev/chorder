/** Sugestões de cor de função (hex). Qualquer cor #rrggbb vale: o `Tag` calcula o tom claro/escuro. */
export const MEDIA_FUNCTION_PALETTE = [
  "#3b82f6", // azul
  "#10b981", // verde
  "#f59e0b", // âmbar
  "#ec4899", // rosa
  "#8b5cf6", // violeta
  "#6b7280", // cinza
] as const;

export const MEDIA_COLOR_NAMES: Record<string, string> = {
  "#3b82f6": "Azul",
  "#10b981": "Verde",
  "#f59e0b": "Âmbar",
  "#ec4899": "Rosa",
  "#8b5cf6": "Violeta",
  "#6b7280": "Cinza",
};

/** Bolinhas de cor das funções que usam cores (ex.: Luzes). */
export const MEDIA_LIGHT_COLORS = [
  { id: "roxo", label: "Roxo", hex: "#8b5cf6" },
  { id: "vermelho", label: "Vermelho", hex: "#ef4444" },
  { id: "azul", label: "Azul", hex: "#3b82f6" },
  { id: "verde", label: "Verde", hex: "#22c55e" },
  { id: "ambar", label: "Âmbar", hex: "#f59e0b" },
  { id: "rosa", label: "Rosa", hex: "#ec4899" },
  { id: "branco", label: "Branco", hex: "#ffffff" },
] as const;
