"use client";

import MediaEntryFields, {
  canSaveDraft,
  filledTasks,
  newTaskDraft,
  type MediaEntryDraft,
} from "@/components/service/ServiceMediaView/MediaEntryFields";
import ColorDot from "@/components/service/ServiceMediaView/ColorDot";
import { legacyMirror, seedTasks, type SeedTask } from "@/lib/media-tasks";
import { fileIcon } from "@/components/service/ServiceMediaView/entryIcon";
import { useMediaFunctionList } from "@/components/media/useMediaFunctionList";
import Tag from "@/components/common/Tag";
import { Button } from "@/components/ui/button";
import { ClientServiceUnit } from "@/prisma/models";
import type { MediaSeed } from "@/schemas/service-media";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

type Props = {
  unit: ClientServiceUnit;
  onUpdate: (changes: Partial<ClientServiceUnit>) => void;
};

const empty = (): MediaEntryDraft => ({ functionId: null, tasks: [newTaskDraft()] });

/**
 * Ações da Mídia pré-salvas num item do modelo. Quando um culto nasce do modelo, elas já aparecem na aba Mídia, no
 * mesmo item. Ficam no próprio item do modelo (`mediaSeed`), junto do resto do esqueleto.
 */
export default function TemplateMediaActions({ unit, onUpdate }: Props) {
  const { functions } = useMediaFunctionList();
  const actions = unit.mediaSeed ?? [];
  // índice em edição, "new" para uma ação nova, ou nada
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<MediaEntryDraft>(empty);

  const fnById = new Map(functions.map((f) => [f.id, f]));

  function open(target: number | "new") {
    const current = target === "new" ? null : actions[target];
    const tasks = current ? seedTasks(current).map((t) => ({ ...newTaskDraft(), ...t })) : [];
    // Ação nova: sugere a primeira função que o item ainda não tem.
    const used = new Set(actions.map((a) => a.functionId));
    const free = functions.find((f) => !used.has(f.id))?.id ?? functions[0]?.id ?? null;
    setDraft(
      current
        ? { functionId: current.functionId, tasks: tasks.length > 0 ? tasks : [newTaskDraft()] }
        : { ...empty(), functionId: free }
    );
    setEditing(target);
  }

  function commit(next: MediaSeed[]) {
    onUpdate({ mediaSeed: next });
  }

  function save() {
    if (!canSaveDraft(draft) || draft.functionId === null) return;
    const fn = fnById.get(draft.functionId);
    const toSeed = (tasks: SeedTask[]): MediaSeed => {
      // `text`, `file` e `colors` ficam como espelho do formato anterior, como na ação do culto.
      const { text, file, colors } = legacyMirror(tasks.map((t) => ({ ...t, done: false })));
      return { functionId: draft.functionId!, tasks, text, file, colors };
    };
    const tasks = filledTasks(draft).map((t) => ({
      text: t.text.trim(),
      colors: fn?.usesColors ? t.colors : [],
      file: t.file.trim(),
    }));
    // Um cartão por função no item: nova ação numa função que já existe entra como tarefas dela.
    const same = editing === "new" ? actions.findIndex((a) => a.functionId === draft.functionId) : -1;
    commit(
      editing === "new"
        ? same >= 0
          ? actions.map((a, i) => (i === same ? toSeed([...seedTasks(a), ...tasks]) : a))
          : [...actions, toSeed(tasks)]
        : actions.map((a, i) => (i === editing ? toSeed(tasks) : a))
    );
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
        return (
          <div key={i} className="flex items-start gap-2 rounded-lg border border-border bg-background px-2 py-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Tag label={fn?.name ?? "Função removida"} color={fn?.color} size="xs" />
              {seedTasks(action).length > 0 && (
                <ul className="flex flex-col gap-0.5">
                  {seedTasks(action).map((t, j) => (
                    <li key={j} className="flex flex-wrap items-center gap-1.5 text-sm leading-5">
                      {t.colors.map((c) => (
                        <ColorDot key={c} value={c} />
                      ))}
                      {t.text && <span className="break-words">{t.text}</span>}
                      {t.file && <TaskFile name={t.file} />}
                    </li>
                  ))}
                </ul>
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

/** Arquivo de uma tarefa pré-salva (só o nome), com o ícone pelo tipo. */
function TaskFile({ name }: { name: string }) {
  const FileIcon = fileIcon(name);
  return (
    <span className="inline-flex max-w-full items-center gap-1 text-xs leading-5 text-muted-foreground">
      <FileIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">Arquivo: </span>
      <span className="truncate">{name}</span>
    </span>
  );
}
