"use client";

import MediaEntryFields, {
  canSaveDraft,
  type MediaEntryDraft,
} from "@/components/service/ServiceMediaView/MediaEntryFields";
import { fileIcon } from "@/components/service/ServiceMediaView/entryIcon";
import { useMediaFunctionList } from "@/components/media/useMediaFunctionList";
import Tag from "@/components/common/Tag";
import { Button } from "@/components/ui/button";
import { MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import { ClientServiceUnit } from "@/prisma/models";
import type { MediaSeed } from "@/schemas/service-media";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

type Props = {
  unit: ClientServiceUnit;
  onUpdate: (changes: Partial<ClientServiceUnit>) => void;
};

const EMPTY: MediaEntryDraft = { functionId: null, text: "", file: "", colors: [] };

/**
 * Ações da Mídia pré-salvas num item do modelo. Quando um culto nasce do modelo, elas já aparecem na aba Mídia, no
 * mesmo item. Ficam no próprio item do modelo (`mediaSeed`), junto do resto do esqueleto.
 */
export default function TemplateMediaActions({ unit, onUpdate }: Props) {
  const { functions } = useMediaFunctionList();
  const actions = unit.mediaSeed ?? [];
  // índice em edição, "new" para uma ação nova, ou nada
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<MediaEntryDraft>(EMPTY);

  const fnById = new Map(functions.map((f) => [f.id, f]));

  function open(target: number | "new") {
    const current = target === "new" ? null : actions[target];
    setDraft(
      current
        ? { functionId: current.functionId, text: current.text, file: current.file, colors: current.colors }
        : { ...EMPTY, functionId: functions[0]?.id ?? null }
    );
    setEditing(target);
  }

  function commit(next: MediaSeed[]) {
    onUpdate({ mediaSeed: next });
  }

  function save() {
    if (!canSaveDraft(draft) || draft.functionId === null) return;
    const fn = fnById.get(draft.functionId);
    const action: MediaSeed = {
      functionId: draft.functionId,
      text: draft.text.trim(),
      file: draft.file.trim(),
      colors: fn?.usesColors ? draft.colors : [],
    };
    commit(editing === "new" ? [...actions, action] : actions.map((a, i) => (i === editing ? action : a)));
    setEditing(null);
  }

  return (
    <section aria-label="Ações da Mídia" className="flex max-h-[45%] shrink-0 flex-col gap-2 overflow-y-auto border-t border-border px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">Ações da Mídia</h3>
        {editing === null && (
          <Button type="button" variant="outline" size="sm" aria-label="Nova ação da Mídia" onClick={() => open("new")}>
            <Plus aria-hidden="true" /> Ação
          </Button>
        )}
      </div>

      {actions.length === 0 && editing === null && (
        <p className="text-sm text-muted-foreground">Nenhuma. Quando um culto nascer deste modelo, a aba Mídia começa vazia neste item.</p>
      )}

      {actions.map((action, i) => {
        if (editing === i) return null;
        const fn = fnById.get(action.functionId);
        const FileIcon = fileIcon(action.file);
        return (
          <div key={i} className="flex items-start gap-2 rounded-lg border border-border bg-background px-2 py-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag label={fn?.name ?? "Função removida"} color={fn?.color} size="xs" />
                {action.colors.map((id) => {
                  const c = MEDIA_LIGHT_COLORS.find((x) => x.id === id);
                  return c ? (
                    <span key={id} role="img" aria-label={c.label} title={c.label} style={{ backgroundColor: c.hex }} className="size-3 rounded-full border border-foreground/20" />
                  ) : null;
                })}
              </div>
              {action.text && <span className="break-words text-sm leading-5">{action.text}</span>}
              {action.file && (
                <span className="inline-flex max-w-full items-center gap-1 self-start text-xs leading-5 text-muted-foreground">
                  <FileIcon aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="sr-only">Arquivo: </span>
                  <span className="truncate">{action.file}</span>
                </span>
              )}
            </div>
            <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Editar ação" onClick={() => open(i)}>
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-destructive"
              aria-label="Remover ação"
              onClick={() => commit(actions.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}

      {editing !== null && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3">
          <MediaEntryFields functions={functions} value={draft} onChange={setDraft} idPrefix="tpl-media" autoFocus />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button type="button" size="sm" disabled={!canSaveDraft(draft)} onClick={save}>
              Salvar
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
