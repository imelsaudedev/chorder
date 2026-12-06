import type { MediaColorId } from "@/schemas/service-media";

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

/**
 * Bolinhas de cor das funções que usam cores (ex.: Luzes): cores de iluminação com nome, na ordem do círculo (do
 * vermelho ao rosa) e, no fim, os brancos e o preto (o Branco e o Preto são as últimas antes da outra cor). As 7
 * originais mantêm id e cor.
 */
export const MEDIA_LIGHT_COLORS: readonly { id: MediaColorId; label: string; hex: string }[] = [
  { id: "vermelho", label: "Vermelho", hex: "#ef4444" },
  { id: "laranja", label: "Laranja", hex: "#f97316" },
  { id: "ambar", label: "Âmbar", hex: "#f59e0b" },
  { id: "amarelo", label: "Amarelo", hex: "#facc15" },
  { id: "lima", label: "Lima", hex: "#84cc16" },
  { id: "verde", label: "Verde", hex: "#22c55e" },
  { id: "ciano", label: "Ciano", hex: "#06b6d4" },
  { id: "ceu", label: "Azul-céu", hex: "#38bdf8" },
  { id: "azul", label: "Azul", hex: "#3b82f6" },
  { id: "anil", label: "Anil", hex: "#4f46e5" },
  { id: "roxo", label: "Roxo", hex: "#8b5cf6" },
  { id: "lavanda", label: "Lavanda", hex: "#c4b5fd" },
  { id: "magenta", label: "Magenta", hex: "#d946ef" },
  { id: "rosa", label: "Rosa", hex: "#ec4899" },
  { id: "branco-quente", label: "Branco quente", hex: "#fde7c3" },
  { id: "branco", label: "Branco", hex: "#ffffff" },
  { id: "preto", label: "Preto", hex: "#111111" },
];

/**
 * As cores da grade do seletor. Saíram da escolha o Âmbar (perto demais do Laranja e do Amarelo) e o Azul-céu
 * (quase igual ao Ciano), cujo lugar ficou com o Preto. Quem já usa as que saíram continua com a bolinha delas:
 * elas seguem valendo para mostrar.
 */
const RETIRED: ReadonlySet<string> = new Set(["ambar", "ceu"]);
export const MEDIA_PICKER_COLORS = MEDIA_LIGHT_COLORS.filter((c) => !RETIRED.has(c.id));

/** Cor escura demais para aparecer no fundo do tema escuro (ex.: Preto): ganha borda mais clara nele. */
export function isVeryDark(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.03;
}

const BY_ID = new Map(MEDIA_LIGHT_COLORS.map((c) => [c.id as string, c]));
const CUSTOM = /^#[0-9a-f]{6}$/;

/**
 * As cores de uma bolinha (uma ou duas, na meia/meia), com nome e hex. Cor livre (`#3366ff`) vira "Cor #3366FF";
 * cor desconhecida fica de fora.
 */
export function colorParts(value: string): { id: string; label: string; hex: string }[] {
  return value.split("/").flatMap((id) => {
    const named = BY_ID.get(id);
    if (named) return [named];
    return CUSTOM.test(id) ? [{ id, label: `Cor ${id.toUpperCase()}`, hex: id }] : [];
  });
}

/** Nome de uma bolinha para leitores de tela e dica: "Azul" ou "Azul e Âmbar (meia/meia)". */
export function colorLabel(value: string): string {
  const parts = colorParts(value);
  return parts.length === 2 ? `${parts[0].label} e ${parts[1].label} (meia/meia)` : parts[0]?.label ?? value;
}
