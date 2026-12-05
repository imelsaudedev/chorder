import { describe, expect, it } from "vitest";
import {
  DEFAULT_ITEM_TYPE_SETTINGS,
  itemTypeColorCss,
  itemTypeSettingsInputSchema,
  resolveItemTypeSettings,
  rowsToSave,
} from "./item-type-settings";

const allItems = () =>
  DEFAULT_ITEM_TYPE_SETTINGS.order.map((type) => ({
    type,
    label: DEFAULT_ITEM_TYPE_SETTINGS.labels[type],
    hue: DEFAULT_ITEM_TYPE_SETTINGS.hues[type],
  }));

describe("resolveItemTypeSettings", () => {
  it("sem nada salvo valem os padrões do código", () => {
    expect(resolveItemTypeSettings([])).toEqual(DEFAULT_ITEM_TYPE_SETTINGS);
  });

  it("aplica nome, tom e ordem; ignora tipo desconhecido e tom do neutro", () => {
    const s = resolveItemTypeSettings([
      { type: "FALA", label: " Palavra ", hue: 200, order: 0 },
      { type: "SONG", label: null, hue: null, order: 1 },
      { type: "OUTRO", label: null, hue: 10, order: null },
      { type: "TEATRO", label: "x", hue: 1, order: -1 },
    ]);
    expect(s.order.slice(0, 2)).toEqual(["FALA", "SONG"]);
    expect(s.order).toHaveLength(9);
    expect(s.labels.FALA).toBe("Palavra");
    expect(s.hues.FALA).toBe(200);
    expect(s.hues.OUTRO).toBe(DEFAULT_ITEM_TYPE_SETTINGS.hues.OUTRO);
  });
});

describe("itemTypeColorCss", () => {
  it("vazio quando nenhum tom mudou", () => {
    expect(itemTypeColorCss(DEFAULT_ITEM_TYPE_SETTINGS)).toBe("");
  });

  it("sobrepõe só o token do tipo alterado, no claro e no escuro", () => {
    const css = itemTypeColorCss({ ...DEFAULT_ITEM_TYPE_SETTINGS, hues: { ...DEFAULT_ITEM_TYPE_SETTINGS.hues, VIDEO: 0 } });
    expect(css).toMatch(/^:root\{--unit-video:oklch\([^)]+ 0\);\}\.dark\{--unit-video:oklch\([^)]+ 0\);\}$/);
  });
});

describe("gravar", () => {
  it("só guarda o que difere do padrão, e a posição de todos", () => {
    const items = allItems().reverse();
    items[0] = { ...items[0], label: "Diversos" }; // OUTRO renomeado
    const rows = rowsToSave(itemTypeSettingsInputSchema.parse({ items }));
    expect(rows[0]).toEqual({ type: "OUTRO", label: "Diversos", hue: null, order: 0 });
    expect(rows.every((r) => r.type === "OUTRO" || (r.label === null && r.hue === null))).toBe(true);
    expect(rows.map((r) => r.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("recusa lista sem todos os tipos, repetida ou com nome vazio", () => {
    const items = allItems();
    expect(itemTypeSettingsInputSchema.safeParse({ items: items.slice(1) }).success).toBe(false);
    expect(itemTypeSettingsInputSchema.safeParse({ items: [...items.slice(1), items[1]] }).success).toBe(false);
    expect(
      itemTypeSettingsInputSchema.safeParse({ items: [{ ...items[0], label: "  " }, ...items.slice(1)] }).success
    ).toBe(false);
    expect(itemTypeSettingsInputSchema.safeParse({ items: [{ ...items[0], hue: 400 }, ...items.slice(1)] }).success).toBe(
      false
    );
  });
});
