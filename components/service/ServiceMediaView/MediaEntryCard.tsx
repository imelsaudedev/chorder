"use client";

import { Button } from "@/components/ui/button";
import { CheckButton } from "@/components/ui/check-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import LeaderAvatars, { type LeaderPerson } from "@/components/service/LeaderAvatars";
import { readableTint, readableTintDark } from "@/lib/color-contrast";
import { MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import type { MediaEntry } from "@/schemas/service-media";
import { ChevronDown, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { fileIcon } from "./entryIcon";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  entry: MediaEntry;
  fn: MediaFunctionItem | undefined;
  functions: MediaFunctionItem[];
  /** Quem está na equipe do dia nesta função: as fotos aparecem entre a etiqueta e o texto. */
  crew: LeaderPerson[];
  canEdit: boolean;
  onChangeFunction: (functionId: number) => void;
  onToggleDone: () => void;
  onEdit: () => void;
  onRemove: () => void;
};

// Mesmo desenho do seletor de tipo do bloco da cifra (`BlockEditor/TypeSelector`): bolinha da cor, nome, seta.
const CHIP =
  "flex h-6 shrink-0 items-center gap-1.5 rounded-sm border border-border bg-background px-2 text-xs font-medium text-foreground shadow-xs";

function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

/**
 * Nota ou arquivo da Mídia num item do roteiro. Fundo e borda são um tom leve da cor da função (sem borda
 * lateral). Tudo centralizado na vertical. A partir de `sm` fica numa linha só, com o texto a 12px da
 * etiqueta. Quem edita troca a função pela própria etiqueta.
 */
export default function MediaEntryCard({ entry, fn, functions, crew, canEdit, onChangeFunction, onToggleDone, onEdit, onRemove }: Props) {
  const color = fn?.color ?? "#6b7280";
  const name = fn?.name ?? "Sem função";
  const FileIcon = fileIcon(entry.file);
  // Ícone na cor da função, legível nos dois temas (o mesmo cálculo do `Tag`)
  const iconStyle = { "--ic": readableTint(color).foreground, "--ic-dark": readableTintDark(color).foreground } as React.CSSProperties;
  return (
    <div
      data-testid="media-entry"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 12%, var(--background))`,
        borderColor: `color-mix(in srgb, ${color} 30%, var(--background))`,
      }}
      className="flex items-start rounded-lg border py-2 pl-1.5 pr-1.5"
    >
      {/* Quem só lê vê a caixa desabilitada (estado, não ação) */}
      <CheckButton
        checked={entry.done}
        color={color}
        disabled={!canEdit}
        className="-my-1"
        onClick={onToggleDone}
        aria-label={entry.done ? (canEdit ? "Marcar como pendente" : "Feito") : canEdit ? "Marcar como feito" : "Pendente"}
      />
      {/* caixa → etiqueta: 8px: 4px do alvo do check + 4px */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pl-1 sm:flex-row sm:items-start sm:gap-3">
        <div className="flex shrink-0 items-center gap-1.5">
          {canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={`Função: ${name}. Trocar`} className={`${CHIP} cursor-pointer transition-colors hover:bg-surface-subtle`}>
                  <Dot color={color} />
                  {name}
                  <ChevronDown size={10} className="text-faint-foreground" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-fit">
                {functions.map((f) => (
                  <DropdownMenuItem key={f.id} onClick={() => onChangeFunction(f.id)} className="cursor-pointer gap-2 text-xs">
                    <Dot color={f.color} />
                    {f.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className={CHIP}>
              <Dot color={color} />
              {name}
            </span>
          )}
          {entry.colors.map((id) => {
            const c = MEDIA_LIGHT_COLORS.find((x) => x.id === id);
            return c ? (
              <span
                key={id}
                title={c.label}
                role="img"
                aria-label={c.label}
                style={{ backgroundColor: c.hex }}
                className="size-3 shrink-0 rounded-full border border-foreground/20"
              />
            ) : null;
          })}
          {crew.length > 0 && (
            <>
              <LeaderAvatars people={crew} />
              <span className="sr-only">Equipe: {crew.map((p) => p.name).join(", ")}</span>
            </>
          )}
        </div>
        {/* A ação: o que fazer (caption do DS, 14px) e, se houver, o arquivo a usar numa etiqueta com o ícone do tipo,
            na cor da função. Como o rótulo de um checkbox, clicar no texto também marca (quem edita). */}
        <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 sm:py-0.5">
          {entry.text && (
            <span
              onClick={canEdit ? onToggleDone : undefined}
              className={`min-w-0 break-words text-sm leading-5 ${canEdit ? "cursor-pointer" : ""} ${entry.done ? "text-muted-foreground line-through" : "text-foreground"}`}
            >
              {entry.text}
            </span>
          )}
          {entry.file && (
            <span
              className={`inline-flex max-w-full items-center gap-1 rounded-sm border border-border bg-background/70 px-1.5 text-xs leading-5 ${entry.done ? "text-muted-foreground" : "text-foreground"}`}
            >
              <FileIcon
                aria-hidden="true"
                style={iconStyle}
                className="size-3.5 shrink-0 text-(--ic) dark:text-(--ic-dark)"
              />
              <span className="sr-only">Arquivo: </span>
              <span className="truncate">{entry.file}</span>
            </span>
          )}
        </div>
      </div>
      {canEdit && (
        <>
          {/* A partir de `sm`: Editar e Remover direto na tira; no celular, num menu ⋮ (menos botões no espaço apertado) */}
          <div className="-my-1 flex shrink-0 items-start max-sm:hidden">
            <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={onEdit} aria-label="Editar">
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-destructive"
              onClick={onRemove}
              aria-label="Remover"
            >
              <Trash2 />
            </Button>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="-my-1 size-8 text-muted-foreground sm:hidden" aria-label="Mais ações">
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit} className="cursor-pointer gap-2">
                <Pencil className="size-4" aria-hidden="true" /> Editar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onRemove} className="cursor-pointer gap-2 text-destructive focus:text-destructive">
                <Trash2 className="size-4" aria-hidden="true" /> Remover
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </div>
  );
}
