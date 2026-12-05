import { Link2, Paperclip } from "lucide-react";

/**
 * Endereço que pode virar link: só http(s) (ou "www.", que ganha https). Qualquer outra
 * coisa (nome de arquivo, `javascript:`...) fica como texto.
 */
export function linkHref(value: string): string | null {
  const v = value.trim();
  if (/^https?:\/\/\S+$/i.test(v)) return v;
  if (/^www\.\S+\.\S+$/i.test(v)) return `https://${v}`;
  return null;
}

/**
 * Link ou arquivo de um item do roteiro (vídeo). Endereço vira link que abre em outra aba
 * quando `interactive`; nome de arquivo fica como texto, com clipe. Fora de `interactive`
 * (dentro de um botão, como a linha do Roteiro) é sempre texto: link dentro de botão não vale.
 */
export default function ItemLink({ value, interactive = false }: { value: string; interactive?: boolean }) {
  const href = linkHref(value);
  const Icon = href ? Link2 : Paperclip;
  const content = (
    <>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{value}</span>
    </>
  );
  if (href && interactive) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-w-0 items-center gap-1 self-start text-sm leading-5 text-secondary underline-offset-2 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {content}
      </a>
    );
  }
  return <span className="flex min-w-0 items-center gap-1 text-sm leading-5 text-muted-foreground">{content}</span>;
}
