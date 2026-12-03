import { describe, expect, it } from "vitest";
import { mergeAvisos, type AvisosState } from "./avisos-merge";

const s = (items: [string, string][], durationMin: number | null = null): AvisosState => ({
  items: items.map(([id, text]) => ({ id, text })),
  durationMin,
});
const ids = (m: AvisosState) => m.items.map((i) => i.id);

describe("mergeAvisos", () => {
  const base = s([["a", "Retiro"], ["b", "Agasalho"], ["c", "Escola"]]);

  it("sem mudança no servidor, vale o que a pessoa fez (ordem, novo, remoção)", () => {
    const next = s([["c", "Escola"], ["a", "Retiro"], ["d", "Novo"]]);
    const { merged, conflicts } = mergeAvisos(base, next, base);
    expect(ids(merged)).toEqual(["c", "a", "d"]);
    expect(conflicts).toEqual([]);
  });

  it("o aviso que outra pessoa adicionou no meio permanece, no fim", () => {
    const current = s([["a", "Retiro"], ["b", "Agasalho"], ["c", "Escola"], ["x", "Do dirigente"]]);
    const next = s([["b", "Agasalho"], ["a", "Retiro"], ["c", "Escola"]]);
    expect(ids(mergeAvisos(base, next, current).merged)).toEqual(["b", "a", "c", "x"]);
  });

  it("remover só vale se ninguém editou o aviso desde a base", () => {
    const next = s([["a", "Retiro"], ["c", "Escola"]]); // removeu b
    expect(ids(mergeAvisos(base, next, base).merged)).toEqual(["a", "c"]);
    const edited = s([["a", "Retiro"], ["b", "Agasalho 2"], ["c", "Escola"]]);
    const r = mergeAvisos(base, next, edited);
    expect(ids(r.merged)).toEqual(["a", "c", "b"]);
    expect(r.merged.items.find((i) => i.id === "b")?.text).toBe("Agasalho 2");
    expect(r.conflicts).toEqual(["b"]);
  });

  it("texto editado pelos dois: vale o do servidor e o aviso é sinalizado", () => {
    const current = s([["a", "Retiro (dia 14)"], ["b", "Agasalho"], ["c", "Escola"]]);
    const next = s([["a", "Retiro de jovens"], ["b", "Agasalho"], ["c", "Escola"]]);
    const r = mergeAvisos(base, next, current);
    expect(r.merged.items[0].text).toBe("Retiro (dia 14)");
    expect(r.conflicts).toEqual(["a"]);
  });

  it("edição só de um lado entra sem conflito", () => {
    const next = s([["a", "Retiro de jovens"], ["b", "Agasalho"], ["c", "Escola"]]);
    const r = mergeAvisos(base, next, base);
    expect(r.merged.items[0].text).toBe("Retiro de jovens");
    expect(r.conflicts).toEqual([]);
  });

  it("duração: muda só se quem edita mudou", () => {
    const b = s([["a", "x"]], 5);
    expect(mergeAvisos(b, s([["a", "x"]], 8), s([["a", "x"]], 5)).merged.durationMin).toBe(8);
    expect(mergeAvisos(b, s([["a", "x"]], 5), s([["a", "x"]], 10)).merged.durationMin).toBe(10);
  });
});
