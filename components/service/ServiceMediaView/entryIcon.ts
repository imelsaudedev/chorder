import type { MediaEntry } from "@/schemas/service-media";
import { FileText, Film, Image as ImageIcon, Music, Presentation, StickyNote, type LucideIcon } from "lucide-react";

const BY_EXTENSION: Record<string, LucideIcon> = {
  png: ImageIcon, jpg: ImageIcon, jpeg: ImageIcon, gif: ImageIcon, webp: ImageIcon, svg: ImageIcon, heic: ImageIcon,
  ppt: Presentation, pptx: Presentation, key: Presentation, odp: Presentation,
  mp4: Film, mov: Film, avi: Film, mkv: Film, webm: Film,
  mp3: Music, wav: Music, m4a: Music, aac: Music, ogg: Music,
};

/**
 * Ícone do cartão da Mídia: nota = `StickyNote`; arquivo = pelo tipo deduzido da extensão do nome
 * (imagem, slides, vídeo, áudio) e `FileText` para o resto (pdf, doc, sem extensão). É só visual: o tipo
 * não é guardado.
 */
export function entryIcon(entry: Pick<MediaEntry, "kind" | "text">): LucideIcon {
  if (entry.kind === "note") return StickyNote;
  const ext = entry.text.trim().toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return (ext && BY_EXTENSION[ext]) || FileText;
}
