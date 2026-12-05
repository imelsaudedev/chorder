import {
  Bell,
  BookBookmark,
  BookOpen,
  CircleEllipsis,
  Drama,
  HandsFolded,
  Mic2,
  Music,
  RectangleHorizontalPlay,
  type LucideIcon,
} from "lucide-react";

export type ServiceUnitTypeValue =
  | "SONG"
  | "FALA"
  | "LEITURA"
  | "ORACAO"
  | "AVISOS"
  | "SERMAO"
  | "VIDEO"
  | "ENCENACAO"
  | "OUTRO";

export type UnitConfig = {
  /** Nome padrão; o Admin pode trocar (Admin → Tipos de item). Na tela, use `useUnitTypes()`. */
  label: string;
  icon: LucideIcon;
  /** Classe da cor; o valor vem do token `--unit-<token>` (app/globals.css ou o ajuste do Admin). */
  color: string;
  /** Sufixo do token de cor (`--unit-<token>`). */
  token: string;
  /** Tom padrão (0–359°) e como a cor é calculada (`lib/item-type-colors.ts`). */
  hue: number;
  colorStyle: "padrao" | "escuro" | "neutro";
};

export const UNIT_CONFIG: Record<ServiceUnitTypeValue, UnitConfig> = {
  SONG: {
    label: "Música",
    icon: Music,
    color: "text-unit-song",
    token: "song",
    hue: 130,
    colorStyle: "padrao",
  },
  FALA: {
    label: "Fala",
    icon: Mic2,
    color: "text-unit-fala",
    token: "fala",
    hue: 195,
    colorStyle: "escuro",
  },
  LEITURA: {
    label: "Leitura",
    icon: BookOpen,
    color: "text-unit-leitura",
    token: "leitura",
    hue: 235,
    colorStyle: "padrao",
  },
  ORACAO: {
    label: "Oração",
    icon: HandsFolded,
    color: "text-unit-oracao",
    token: "oracao",
    hue: 308,
    colorStyle: "padrao",
  },
  AVISOS: {
    label: "Avisos",
    icon: Bell,
    color: "text-unit-avisos",
    token: "avisos",
    hue: 75,
    colorStyle: "padrao",
  },
  SERMAO: {
    label: "Sermão",
    icon: BookBookmark,
    color: "text-unit-sermao",
    token: "sermao",
    hue: 272,
    colorStyle: "padrao",
  },
  // Só na liturgia da igreja (`lib/service-profile.ts`).
  VIDEO: {
    label: "Vídeo",
    icon: RectangleHorizontalPlay,
    color: "text-unit-video",
    token: "video",
    hue: 27,
    colorStyle: "padrao",
  },
  ENCENACAO: {
    label: "Encenação",
    icon: Drama,
    color: "text-unit-encenacao",
    token: "encenacao",
    hue: 345,
    colorStyle: "padrao",
  },
  // Item genérico (o que não cabe nos outros tipos): ícone neutro, sem cor de destaque.
  OUTRO: {
    label: "Outro",
    icon: CircleEllipsis,
    color: "text-unit-outro",
    token: "outro",
    hue: 257,
    colorStyle: "neutro",
  },
};

/** Ordem padrão dos tipos (a do seletor "Adicionar item"); o Admin pode reordenar. */
export const DEFAULT_TYPE_ORDER: ServiceUnitTypeValue[] = [
  "SONG",
  "FALA",
  "ORACAO",
  "LEITURA",
  "SERMAO",
  "AVISOS",
  "VIDEO",
  "ENCENACAO",
  "OUTRO",
];
