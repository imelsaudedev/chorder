import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { legacyPositionsToKeys, useCollapsedUnits } from "./useCollapsedUnits";

const units = [{ uid: "a" }, { uid: "b" }, { uid: "c" }];

afterEach(() => window.localStorage.clear());

describe("useCollapsedUnits", () => {
  it("guarda pelo uid: reordenar a cifra mantém o mesmo bloco minimizado", () => {
    const { result, rerender } = renderHook(({ list }) => useCollapsedUnits(7, list), { initialProps: { list: units } });
    act(() => result.current[1](1)); // minimiza "b"
    expect([...result.current[0]]).toEqual([1]);
    rerender({ list: [{ uid: "b" }, { uid: "a" }, { uid: "c" }] });
    expect([...result.current[0]]).toEqual([0]);
    expect(JSON.parse(window.localStorage.getItem("collapsed-units:v2:7")!)).toEqual(["b"]);
  });

  it("converte a lista antiga (por posição) e não apaga a antiga", () => {
    window.localStorage.setItem("collapsed-units:7", JSON.stringify([2]));
    const { result } = renderHook(() => useCollapsedUnits(7, units));
    expect([...result.current[0]]).toEqual([2]);
    expect(JSON.parse(window.localStorage.getItem("collapsed-units:v2:7")!)).toEqual(["c"]);
    expect(window.localStorage.getItem("collapsed-units:7")).toBe("[2]");
  });
});

describe("legacyPositionsToKeys", () => {
  it("ignora posições fora da lista e formato inesperado; sem uid usa a posição", () => {
    expect(legacyPositionsToKeys([0, 5, -1, "x"], [{ uid: "a" }])).toEqual(["a"]);
    expect(legacyPositionsToKeys("nada", units)).toEqual([]);
    expect(legacyPositionsToKeys([1], [{}, {}])).toEqual(["#1"]);
  });
});
