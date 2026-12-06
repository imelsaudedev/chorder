import { colorLabel, colorParts, isVeryDark } from "@/lib/media-palette";
import { cn } from "@/lib/utils";

/**
 * Bolinha de cor da Mídia: uma cor, ou meia/meia (duas cores lado a lado, divididas na vertical). Borda fina para
 * o branco aparecer no fundo claro; no tema escuro, mais clara quando a cor é muito escura (Preto).
 */
export default function ColorDot({ value, className, decorative = false }: { value: string; className?: string; decorative?: boolean }) {
  const parts = colorParts(value);
  if (parts.length === 0) return null;
  const background =
    parts.length === 2 ? `linear-gradient(90deg, ${parts[0].hex} 50%, ${parts[1].hex} 50%)` : parts[0].hex;
  const label = colorLabel(value);
  return (
    <span
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
      title={label}
      style={{ background }}
      className={cn(
        "inline-block size-3 shrink-0 rounded-full border border-foreground/20",
        // Preto (ou cor livre muito escura) some no fundo do tema escuro: borda mais clara nele.
        parts.some((p) => isVeryDark(p.hex)) && "dark:border-foreground/70",
        className
      )}
    />
  );
}
