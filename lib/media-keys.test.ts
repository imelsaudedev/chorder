import { describe, expect, it } from "vitest";
import { isMediaOnlyKey, mediaOnlyKey, orphanKeys } from "./media-keys";

describe("itens só da Mídia (pré e pós-culto)", () => {
  it("as chaves deles nunca contam como removidas do Roteiro", () => {
    const pre = mediaOnlyKey("p1");
    expect(isMediaOnlyKey(pre)).toBe(true);
    expect(isMediaOnlyKey("u1")).toBe(false);
    const entries = { [pre]: [{}], [mediaOnlyKey("q2")]: [{}], sumiu: [{}] };
    expect(orphanKeys(entries, { sections: [] })).toEqual(["sumiu"]);
  });
});
