"use client";

import { Button } from "@/components/ui/button";
import { CheckButton } from "@/components/ui/check-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import type { MediaEntry } from "@/schemas/service-media";
import { ChevronDown, Pencil, X } from "lucide-react";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  entry: MediaEntry;
  fn: MediaFunctionItem | undefined;
  functions: MediaFunctionItem[];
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
export default function MediaEntryCard({ entry, fn, functions, canEdit, onChangeFunction, onToggleDone, onEdit, onRemove }: Props) {
  const color = fn?.color ?? "#6b7280";
  const name = fn?.name ?? "Sem função";
  return (
    <div
      data-testid="media-entry"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 12%, var(--background))`,
        borderColor: `color-mix(in srgb, ${color} 30%, var(--background))`,
      }}
      className="flex items-center rounded-lg border py-2 pl-1.5 pr-3"
    >
      {/* Quem só lê vê a caixa desabilitada (estado, não ação) */}
      <CheckButton
        checked={entry.done}
        color={color}
        disabled={!canEdit}
        onClick={onToggleDone}
        aria-label={entry.done ? (canEdit ? "Marcar como pendente" : "Feito") : canEdit ? "Marcar como feito" : "Pendente"}
      />
      {/* caixa → etiqueta: 8px: 4px do alvo do check + 4px */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pl-1 sm:flex-row sm:items-center sm:gap-3">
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
        </div>
        {/* Variante caption do DS (14px, sans 400) */}
        {/* Como o rótulo de um checkbox: clicar no texto também marca (quem edita) */}
        <span
          onClick={canEdit ? onToggleDone : undefined}
          className={`min-w-0 break-words text-sm leading-5 ${canEdit ? "cursor-pointer" : ""} ${entry.done ? "text-muted-foreground line-through" : "text-foreground"}`}
        >
          {entry.text}
        </span>
      </div>
      {canEdit && (
        <div className="-mr-1.5 flex shrink-0 items-center">
          <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={onEdit} aria-label="Editar">
            <Pencil />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={onRemove} aria-label="Remover">
            <X />
          </Button>
        </div>
      )}
    </div>
  );
}
