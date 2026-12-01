import { describe, expect, it } from "vitest";
import { fitsOneLine } from "./useFitsOneLine";

describe("fitsOneLine", () => {
  it("conta os vãos entre os itens", () => {
    expect(fitsOneLine([100, 200, 150], 16, 482)).toBe(true);
    expect(fitsOneLine([100, 200, 150], 16, 481)).toBe(false);
  });

  it("um item só não tem vão", () => {
    expect(fitsOneLine([100], 16, 100)).toBe(true);
  });
});
