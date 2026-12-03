import { FileText, Film, Image as ImageIcon, Music, Presentation } from "lucide-react";
import { describe, expect, it } from "vitest";
import { fileIcon } from "./entryIcon";

describe("fileIcon", () => {
  it("escolhe o ícone pela extensão", () => {
    expect(fileIcon("aviso-natal.PNG")).toBe(ImageIcon);
    expect(fileIcon("culto.pptx")).toBe(Presentation);
    expect(fileIcon("abertura.mp4")).toBe(Film);
    expect(fileIcon("playback.mp3")).toBe(Music);
  });

  it("outros e sem extensão ficam com FileText", () => {
    expect(fileIcon("ordem.pdf")).toBe(FileText);
    expect(fileIcon("slides do aviso")).toBe(FileText);
  });
});
