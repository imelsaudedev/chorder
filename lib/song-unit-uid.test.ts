import { describe, expect, it } from "vitest";
import { newUnitUid, normalizeBodyUnitUids, withUnitUids } from "./song-unit-uid";

describe("withUnitUids", () => {
  it("preenche o que falta e mantém o que existe", () => {
    const out = withUnitUids([{ uid: "a" }, {}, { uid: "" }, { uid: null }]);
    expect(out[0].uid).toBe("a");
    expect(new Set(out.map((u) => u.uid)).size).toBe(4);
    expect(out.every((u) => u.uid.length > 0)).toBe(true);
  });
  it("troca o repetido, mantendo o primeiro", () => {
    const out = withUnitUids([{ uid: "a", n: 1 }, { uid: "a", n: 2 }]);
    expect(out[0].uid).toBe("a");
    expect(out[1].uid).not.toBe("a");
    expect(out[1].n).toBe(2);
  });
  it("devolve a mesma lista quando nada muda (não marca formulário como alterado)", () => {
    const list = [{ uid: "a" }, { uid: "b" }];
    expect(withUnitUids(list)).toBe(list);
  });
  it("undefined continua undefined", () => {
    expect(withUnitUids(undefined)).toBeUndefined();
  });
});

describe("normalizeBodyUnitUids", () => {
  it("normaliza units de um corpo e ignora o resto", () => {
    const body = normalizeBodyUnitUids({ id: 1, units: [{ content: "x" }] }) as unknown as { units: { uid: string }[] };
    expect(body.units[0].uid).toMatch(/^[0-9a-f-]{36}$/);
    expect(normalizeBodyUnitUids(null)).toBeNull();
    expect(normalizeBodyUnitUids({ units: "nada" })).toEqual({ units: "nada" });
  });
});

describe("newUnitUid", () => {
  it("formato de UUID v4", () => {
    expect(newUnitUid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
