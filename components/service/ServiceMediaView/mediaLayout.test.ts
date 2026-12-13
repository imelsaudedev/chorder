import { describe, expect, it } from "vitest";
import { DEFAULT_MEDIA_LAYOUT, isDefaultMediaLayout, parseMediaLayout } from "./mediaLayout";

describe("parseMediaLayout", () => {
  it("vale o padrão para o que falta ou vem com tipo errado", () => {
    expect(parseMediaLayout(null)).toEqual(DEFAULT_MEDIA_LAYOUT);
    expect(parseMediaLayout({ times: false, people: "não", columns: "três" })).toEqual({ ...DEFAULT_MEDIA_LAYOUT, times: false });
    expect(parseMediaLayout({ columns: "one", checkboxes: false })).toEqual({ ...DEFAULT_MEDIA_LAYOUT, columns: "one", checkboxes: false });
  });

  it("diz quando algo difere do padrão", () => {
    expect(isDefaultMediaLayout(DEFAULT_MEDIA_LAYOUT)).toBe(true);
    expect(isDefaultMediaLayout({ ...DEFAULT_MEDIA_LAYOUT, typeLabels: false })).toBe(false);
  });
});
