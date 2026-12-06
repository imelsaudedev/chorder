"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { entryTasks } from "@/lib/media-tasks";
import type { MediaEntry, MediaTask } from "@/schemas/service-media";
import { useState } from "react";
import MediaEntryFields, { canSaveDraft, filledTasks, newTaskDraft, type MediaEntryDraft } from "./MediaEntryFields";
import type { MediaFunctionItem } from "./useServiceMedia";

export type MediaEntryValues = { functionId: number; file: string; tasks: MediaTask[] };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  functions: MediaFunctionItem[];
  /** Entrada em edição; ausente = adicionar. */
  entry?: MediaEntry;
  onSubmit: (values: MediaEntryValues) => void;
};

/** Adicionar ou editar uma ação da Mídia (gaveta no celular, painel à direita no desktop). */
export default function MediaEntryForm({ open, onOpenChange, functions, entry, onSubmit }: Props) {
  const existing = entry ? entryTasks(entry) : [];
  const [draft, setDraft] = useState<MediaEntryDraft>({
    functionId: entry?.functionId ?? functions[0]?.id ?? null,
    file: entry?.file ?? "",
    tasks: existing.length > 0 ? existing.map(({ id, text, colors }) => ({ id, text, colors })) : [newTaskDraft()],
  });
  const fn = functions.find((f) => f.id === draft.functionId);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSaveDraft(draft) || draft.functionId === null) return;
    // Cada tarefa que já existia mantém o seu ✓; as em branco ficam de fora.
    const doneById = new Map(existing.map((t) => [t.id, t.done]));
    onSubmit({
      functionId: draft.functionId,
      file: draft.file.trim(),
      tasks: filledTasks(draft).map((t) => ({
        id: t.id,
        text: t.text.trim(),
        colors: fn?.usesColors ? t.colors : [],
        done: doneById.get(t.id) ?? false,
      })),
    });
    onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={entry ? "Editar ação" : "Nova ação"}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6">
        <MediaEntryFields functions={functions} value={draft} onChange={setDraft} autoFocus />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={!canSaveDraft(draft)}>Salvar</Button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
