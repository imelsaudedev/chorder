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

type UnitConfig = {
  label: string;
  icon: LucideIcon;
  color: string;
};

export const UNIT_CONFIG: Record<ServiceUnitTypeValue, UnitConfig> = {
  SONG: {
    label: "Música",
    icon: Music,
    color: "text-unit-song",
  },
  FALA: {
    label: "Fala",
    icon: Mic2,
    color: "text-unit-fala",
  },
  LEITURA: {
    label: "Leitura",
    icon: BookOpen,
    color: "text-unit-leitura",
  },
  ORACAO: {
    label: "Oração",
    icon: HandsFolded,
    color: "text-unit-oracao",
  },
  AVISOS: {
    label: "Avisos",
    icon: Bell,
    color: "text-unit-avisos",
  },
  SERMAO: {
    label: "Sermão",
    icon: BookBookmark,
    color: "text-unit-sermao",
  },
  // Só na liturgia da igreja (`lib/service-profile.ts`).
  VIDEO: {
    label: "Vídeo",
    icon: RectangleHorizontalPlay,
    color: "text-unit-video",
  },
  ENCENACAO: {
    label: "Encenação",
    icon: Drama,
    color: "text-unit-encenacao",
  },
  // Item genérico (o que não cabe nos outros tipos): ícone neutro, sem cor de destaque.
  OUTRO: {
    label: "Outro",
    icon: CircleEllipsis,
    color: "text-unit-outro",
  },
};
