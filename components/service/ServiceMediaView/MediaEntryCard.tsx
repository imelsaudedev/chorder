"use client";

import Tag from "@/components/common/Tag";
import { MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import type { MediaEntry } from "@/schemas/service-media";
import { Check, FileText, Pencil, StickyNote, X } from "lucide-react";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  entry: MediaEntry;
  fn: MediaFunctionItem | undefined;
  canEdit: boolean;
  onToggleDone: () => void;
  onEdit: () => void;
  onRemove: () => void;
};

/**
 * Nota ou arquivo da Mídia num item do roteiro. Fundo e borda são um tom leve da cor da função (sem
 * borda lateral). A partir de `sm` fica numa linha só, com a coluna do chip de largura fixa para as
 * descrições começarem no mesmo ponto em todos os cartões.
 */
export default function MediaEntryCard({ entry, fn, canEdit, onToggleDone, onEdit, onRemove }: Props) {
  const color = fn?.color ?? "#6b7280";
  const Icon = entry.kind === "file" ? FileText : StickyNote;
  return (
    <div
      data-testid="media-entry"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 12%, var(--background))`,
        borderColor: `color-mix(in srgb, ${color} 30%, var(--background))`,
      }}
      className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-4"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex shrink-0 items-center gap-1.5 sm:w-40">
          <Tag label={fn?.name ?? "Sem função"} color={color} size="xs" />
          <Icon className="size-3.5 text-muted-foreground" aria-label={entry.kind === "file" ? "Arquivo" : "Nota"} />
          {entry.colors.map((id) => {
            const c = MEDIA_LIGHT_COLORS.find((x) => x.id === id);
            return c ? (
              <span
                key={id}
                title={c.label}
                role="img"
                aria-label={c.label}
                style={{ backgroundColor: c.hex }}
                className="size-3 rounded-full border border-foreground/20"
              />
            ) : null;
          })}
        </div>
        <span className={`min-w-0 break-words ${entry.done ? "text-muted-foreground line-through" : "text-foreground"}`}>
          {entry.text}
        </span>
      </div>
      {canEdit && (
        <div className="-my-1 -mr-1.5 flex shrink-0 items-center">
          <button
            type="button"
            onClick={onToggleDone}
            aria-pressed={entry.done}
            aria-label={entry.done ? "Marcar como pendente" : "Marcar como feito"}
            className={`grid size-8 place-items-center rounded-md hover:bg-foreground/5 ${entry.done ? "text-success-text" : "text-muted-foreground"}`}
          >
            <Check className="size-4" />
          </button>
          <button type="button" onClick={onEdit} aria-label="Editar" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-foreground/5">
            <Pencil className="size-4" />
          </button>
          <button type="button" onClick={onRemove} aria-label="Remover" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-foreground/5">
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
