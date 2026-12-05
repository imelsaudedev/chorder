import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { UNIT_CONFIG } from "@/components/service/ServicePlanEditor/unitConfig";
import { deriveItemTypeColors } from "./item-type-colors";

// Os tokens --unit-* do CSS (primeiro bloco: claro; segundo: escuro).
const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");
function tokens(theme: 0 | 1): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  const re = /--unit-([a-z]+): oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\);/g;
  const seen: Record<string, number> = {};
  for (const m of css.matchAll(re)) {
    const n = (seen[m[1]] = (seen[m[1]] ?? -1) + 1);
    if (n === theme) out[m[1]] = [Number(m[2]) / 100, Number(m[3]), Number(m[4])];
  }
  return out;
}

describe("deriveItemTypeColors", () => {
  it("reproduz os padrões de app/globals.css a partir do tom de cada tipo", () => {
    const light = tokens(0);
    const dark = tokens(1);
    for (const cfg of Object.values(UNIT_CONFIG)) {
      const d = deriveItemTypeColors(cfg.hue, cfg.colorStyle);
      expect([d.light.l, d.light.c, d.light.h], `${cfg.token} claro`).toEqual(light[cfg.token]);
      expect([d.dark.l, d.dark.c, d.dark.h], `${cfg.token} escuro`).toEqual(dark[cfg.token]);
    }
  });

  it("qualquer tom fica com contraste de ícone (>= 3,5:1 no claro, >= 6:1 no escuro)", () => {
    for (let h = 0; h < 360; h += 5) {
      for (const style of ["padrao", "escuro"] as const) {
        const d = deriveItemTypeColors(h, style);
        expect(d.light.contrast, `${style} ${h}° claro`).toBeGreaterThanOrEqual(3.5);
        expect(d.dark.contrast, `${style} ${h}° escuro`).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("normaliza o tom e o neutro ignora o tom", () => {
    expect(deriveItemTypeColors(-30, "padrao").light.h).toBe(330);
    expect(deriveItemTypeColors(10, "neutro")).toEqual(deriveItemTypeColors(200, "neutro"));
  });
});
