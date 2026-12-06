import { describe, expect, it } from "vitest";
import { MEDIA_POS_KEY, MEDIA_PRE_KEY, orphanKeys } from "./media-keys";

describe("pré e pós-culto (só na Mídia)", () => {
  it("as chaves reservadas nunca contam como removidas do Roteiro", () => {
    const entries = { [MEDIA_PRE_KEY]: [{}], [MEDIA_POS_KEY]: [{}], sumiu: [{}] };
    expect(orphanKeys(entries, { sections: [] })).toEqual(["sumiu"]);
  });
});
