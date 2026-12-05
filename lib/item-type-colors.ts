// Cor de um tipo de item do roteiro a partir só do tom (0–359°), pelas regras da
// paleta (docs/design-system.md, "Itens da liturgia"). O Admin escolhe o tom; claro e
// escuro saem daqui, então o contraste nunca fica abaixo do mínimo.
//
//  - "padrao": claro com claridade 56,5% e saturação 0,19; se nesse tom a tela não
//    alcança a saturação, clareia em passos de 0,5% até alcançar ou até o contraste
//    com o branco chegar a 3,5:1. Escuro: 76,5% e até 0,14.
//  - "escuro" (Fala): bem mais escuro nos dois temas, exceção de propósito.
//  - "neutro" (Outro): cinza-azulado, sem tom; o Admin não escolhe cor.
//
// Os padrões em app/globals.css são exatamente o que esta regra calcula
// (item-type-colors.test.ts confere).

export type ColorStyle = "padrao" | "escuro" | "neutro";
export type ThemeColor = { l: number; c: number; h: number; css: string; hex: string; contrast: number };

type Lin = [number, number, number];

function oklchToLinear(l: number, c: number, h: number): Lin {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

const inGamut = (lin: Lin) => lin.every((v) => v >= -1e-4 && v <= 1 + 1e-4);
const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

function luminance(lin: Lin): number {
  const [r, g, b] = lin.map(clamp01);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: number, b: number): number {
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

function toHex(lin: Lin): string {
  const enc = (v: number) => {
    const x = clamp01(v);
    const s = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(s * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${lin.map(enc).join("")}`;
}

/** Maior saturação que a tela (sRGB) mostra nessa claridade e tom. */
function maxChroma(l: number, h: number): number {
  let lo = 0;
  let hi = 0.4;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear(l, mid, h))) lo = mid;
    else hi = mid;
  }
  return lo;
}

const WHITE = 1;
/** Fundo do tema escuro (#111113). */
const DARK_BG = luminance([0x11, 0x11, 0x13].map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4) as Lin);

function make(l: number, c: number, h: number, bg: number): ThemeColor {
  // Arredonda como está escrito no CSS, para o calculado e o padrão baterem.
  const L = Math.round(l * 1000) / 1000;
  const C = Math.round(c * 1000) / 1000;
  const lin = oklchToLinear(L, C, h);
  return {
    l: L,
    c: C,
    h,
    css: `oklch(${(L * 100).toFixed(1)}% ${C.toFixed(3)} ${h})`,
    hex: toHex(lin),
    contrast: Math.round(contrastRatio(luminance(lin), bg) * 100) / 100,
  };
}

const LIGHT = { l: 0.565, c: 0.19, minContrast: 3.5, step: 0.005 };
const DARK = { l: 0.765, c: 0.14 };

function lightPadrao(h: number): ThemeColor {
  let l = LIGHT.l;
  let c = Math.min(LIGHT.c, maxChroma(l, h));
  while (c < LIGHT.c - 1e-3) {
    const l2 = l + LIGHT.step;
    const c2 = Math.min(LIGHT.c, maxChroma(l2, h));
    if (contrastRatio(luminance(oklchToLinear(l2, c2, h)), WHITE) < LIGHT.minContrast) break;
    l = l2;
    c = c2;
  }
  return make(l, c, h, WHITE);
}

/** Cores do tipo nos dois temas. */
export function deriveItemTypeColors(hue: number, style: ColorStyle): { light: ThemeColor; dark: ThemeColor } {
  const h = ((Math.round(hue) % 360) + 360) % 360;
  if (style === "neutro") {
    return { light: make(0.565, 0.025, 257, WHITE), dark: make(0.765, 0.025, 257, DARK_BG) };
  }
  if (style === "escuro") {
    return {
      light: make(0.46, Math.min(0.079, maxChroma(0.46, h)), h, WHITE),
      dark: make(0.68, Math.min(0.1, maxChroma(0.68, h)), h, DARK_BG),
    };
  }
  return { light: lightPadrao(h), dark: make(DARK.l, Math.min(DARK.c, maxChroma(DARK.l, h)), h, DARK_BG) };
}

/** Cor de um tom qualquer na claridade média, para desenhar o trilho do seletor. */
export function hueSwatch(h: number): string {
  return `oklch(65% 0.15 ${h})`;
}
