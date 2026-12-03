import { FileText, Film, Image as ImageIcon, Music, Presentation, type LucideIcon } from "lucide-react";

const BY_EXTENSION: Record<string, LucideIcon> = {
  png: ImageIcon, jpg: ImageIcon, jpeg: ImageIcon, gif: ImageIcon, webp: ImageIcon, svg: ImageIcon, heic: ImageIcon,
  ppt: Presentation, pptx: Presentation, key: Presentation, odp: Presentation,
  mp4: Film, mov: Film, avi: Film, mkv: Film, webm: Film,
  mp3: Music, wav: Music, m4a: Music, aac: Music, ogg: Music,
};

/**
 * Ícone do arquivo de uma ação da Mídia, pelo tipo deduzido da extensão do nome (imagem, slides, vídeo, áudio);
 * `FileText` para o resto (pdf, doc, sem extensão). É só visual: o tipo não é guardado.
 */
export function fileIcon(name: string | null | undefined): LucideIcon {
  const ext = (name ?? "").trim().toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return (ext && BY_EXTENSION[ext]) || FileText;
}
