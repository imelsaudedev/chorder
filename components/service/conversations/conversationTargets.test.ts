import { describe, expect, it } from "vitest";
import { firstLyricLine, songBlockTargets } from "./conversationTargets";

describe("firstLyricLine", () => {
  it("primeira linha com letra, sem acordes nem diretivas", () => {
    expect(firstLyricLine("{comment: Só voz}\n\n[G]A cada mo[C]mento  ")).toBe("A cada momento");
    expect(firstLyricLine("[G] [C] [D]")).toBe("");
  });
});

describe("songBlockTargets", () => {
  it("cada bloco com uid vira um alvo: bloco e primeira linha, música, na ordem do culto", () => {
    const service = {
      units: [
        { type: "OUTRO" },
        {
          type: "SONG",
          metadata: null,
          arrangement: {
            id: 7,
            song: { title: "A Cada Momento" },
            units: [
              { type: "VERSE", content: "[G]A cada momento", uid: "a" },
              { type: "VERSE", content: "Ao sentar", uid: "b" },
              { type: "CHORUS", content: "", uid: "c" },
              { type: "CHORUS", content: "sem uid" },
            ],
          },
        },
      ],
    } as never;
    const targets = songBlockTargets(service, (t) => ({ VERSE: "Verso", CHORUS: "Refrão" })[t] ?? t);
    expect([...targets.keys()]).toEqual(["song-block|7:a", "song-block|7:b", "song-block|7:c"]);
    expect(targets.get("song-block|7:b")).toMatchObject({ title: "Verso 2: Ao sentar", subtitle: "Cifras · A Cada Momento" });
    expect(targets.get("song-block|7:c")!.title).toBe("Refrão 1");
    expect(targets.get("song-block|7:a")!.order).toBeLessThan(targets.get("song-block|7:b")!.order);
  });
});
