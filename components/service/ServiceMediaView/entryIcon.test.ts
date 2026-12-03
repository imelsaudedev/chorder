import { FileText, Film, Image as ImageIcon, Music, Presentation, StickyNote } from "lucide-react";
import { describe, expect, it } from "vitest";
import { entryIcon } from "./entryIcon";

describe("entryIcon", () => {
  it("nota usa StickyNote, sem olhar o texto", () => {
    expect(entryIcon({ kind: "note", text: "foto.png" })).toBe(StickyNote);
  });

  it("arquivo escolhe o ícone pela extensão", () => {
    expect(entryIcon({ kind: "file", text: "aviso-natal.PNG" })).toBe(ImageIcon);
    expect(entryIcon({ kind: "file", text: "culto.pptx" })).toBe(Presentation);
    expect(entryIcon({ kind: "file", text: "abertura.mp4" })).toBe(Film);
    expect(entryIcon({ kind: "file", text: "playback.mp3" })).toBe(Music);
  });

  it("outros e sem extensão ficam com FileText", () => {
    expect(entryIcon({ kind: "file", text: "ordem.pdf" })).toBe(FileText);
    expect(entryIcon({ kind: "file", text: "slides do aviso" })).toBe(FileText);
  });
});
