import { describe, expect, it } from "vitest";
import { mediaOnlyRanges } from "./media-extras";

const at = (h: number, m: number) => new Date(2026, 11, 6, h, m);
const hm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

describe("mediaOnlyRanges", () => {
  it("pré-culto: em sequência, o último termina quando o culto começa", () => {
    const r = mediaOnlyRanges("pre", [{ durationMin: 30 }, { durationMin: null }, { durationMin: 15 }], at(19, 0), null);
    expect(r.map((x) => `${hm(x!.start)}-${hm(x!.end)}`)).toEqual(["18:15-18:45", "18:45-18:45", "18:45-19:00"]);
  });

  it("pós-culto: em sequência a partir do término previsto", () => {
    const r = mediaOnlyRanges("pos", [{ durationMin: 10 }, { durationMin: 20 }], null, at(20, 35));
    expect(r.map((x) => `${hm(x!.start)}-${hm(x!.end)}`)).toEqual(["20:35-20:45", "20:45-21:05"]);
  });

  it("sem horário do culto, sem horários", () => {
    expect(mediaOnlyRanges("pre", [{ durationMin: 5 }], null, null)).toEqual([null]);
  });
});
