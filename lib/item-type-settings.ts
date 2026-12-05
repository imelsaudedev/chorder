import { DEFAULT_TYPE_ORDER, UNIT_CONFIG, type ServiceUnitTypeValue } from "@/components/service/ServicePlanEditor/unitConfig";
import { deriveItemTypeColors } from "@/lib/item-type-colors";
import { z } from "zod";

// Ajustes do Admin nos tipos de item (nome, tom da cor, ordem), por cima dos padrões
// do código. Puro: sem banco aqui (a leitura com cache fica em item-type-settings-server.ts).

/** O que o app usa: um registro por tipo, já com os ajustes aplicados. */
export type ItemTypeSettings = {
  /** Todos os tipos, na ordem escolhida. */
  order: ServiceUnitTypeValue[];
  labels: Record<ServiceUnitTypeValue, string>;
  hues: Record<ServiceUnitTypeValue, number>;
};

export type ItemTypeSettingRow = { type: string; label: string | null; hue: number | null; order: number | null };

const TYPES = Object.keys(UNIT_CONFIG) as ServiceUnitTypeValue[];
const isType = (t: string): t is ServiceUnitTypeValue => t in UNIT_CONFIG;

export const DEFAULT_ITEM_TYPE_SETTINGS: ItemTypeSettings = {
  order: DEFAULT_TYPE_ORDER,
  labels: Object.fromEntries(TYPES.map((t) => [t, UNIT_CONFIG[t].label])) as Record<ServiceUnitTypeValue, string>,
  hues: Object.fromEntries(TYPES.map((t) => [t, UNIT_CONFIG[t].hue])) as Record<ServiceUnitTypeValue, number>,
};

/** Aplica as linhas salvas sobre os padrões. Linha de tipo que não existe mais é ignorada. */
export function resolveItemTypeSettings(rows: ItemTypeSettingRow[]): ItemTypeSettings {
  const byType = new Map(rows.filter((r) => isType(r.type)).map((r) => [r.type as ServiceUnitTypeValue, r]));
  const rank = (t: ServiceUnitTypeValue) => byType.get(t)?.order ?? 1000 + DEFAULT_TYPE_ORDER.indexOf(t);
  const order = [...DEFAULT_TYPE_ORDER].sort((a, b) => rank(a) - rank(b));
  const labels = { ...DEFAULT_ITEM_TYPE_SETTINGS.labels };
  const hues = { ...DEFAULT_ITEM_TYPE_SETTINGS.hues };
  for (const [t, r] of byType) {
    if (r.label?.trim()) labels[t] = r.label.trim();
    // O neutro (Outro) não tem tom: ignora o que vier.
    if (r.hue != null && UNIT_CONFIG[t].colorStyle !== "neutro") hues[t] = ((r.hue % 360) + 360) % 360;
  }
  return { order, labels, hues };
}

/**
 * CSS que sobrepõe os tokens `--unit-*` só dos tipos com tom diferente do padrão
 * (os padrões já estão em app/globals.css). Vazio quando nada mudou.
 */
export function itemTypeColorCss(settings: ItemTypeSettings): string {
  const light: string[] = [];
  const dark: string[] = [];
  for (const t of TYPES) {
    const cfg = UNIT_CONFIG[t];
    if (settings.hues[t] === cfg.hue) continue;
    const c = deriveItemTypeColors(settings.hues[t], cfg.colorStyle);
    light.push(`--unit-${cfg.token}:${c.light.css};`);
    dark.push(`--unit-${cfg.token}:${c.dark.css};`);
  }
  if (light.length === 0) return "";
  return `:root{${light.join("")}}.dark{${dark.join("")}}`;
}

/** Corpo do PUT do Admin: todos os tipos, na ordem nova, com nome e tom. */
export const itemTypeSettingsInputSchema = z.object({
  items: z
    .array(
      z.object({
        type: z.string(),
        label: z.string().trim().min(1, "O nome não pode ficar vazio").max(30, "Nome com até 30 letras"),
        hue: z.number().int().min(0).max(359),
      })
    )
    .refine(
      (items) => items.length === TYPES.length && TYPES.every((t) => items.some((i) => i.type === t)),
      "A lista precisa ter todos os tipos, uma vez cada"
    ),
});

/**
 * Linhas a gravar: guarda só o que difere do padrão (nome e tom nulos quando iguais) e a
 * posição de todos. Assim, mudar um padrão no código ainda vale para quem não o ajustou.
 */
export function rowsToSave(input: z.infer<typeof itemTypeSettingsInputSchema>): ItemTypeSettingRow[] {
  return input.items.map((item, index) => {
    const t = item.type as ServiceUnitTypeValue;
    const cfg = UNIT_CONFIG[t];
    return {
      type: t,
      label: item.label === cfg.label ? null : item.label,
      hue: cfg.colorStyle === "neutro" || item.hue === cfg.hue ? null : item.hue,
      order: index,
    };
  });
}
