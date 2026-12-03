"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Button } from "@/components/ui/button";
import type { MediaEntry } from "@/schemas/service-media";
import { useState } from "react";
import MediaEntryFields, { canSaveDraft, type MediaEntryDraft } from "./MediaEntryFields";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  functions: MediaFunctionItem[];
  /** Entrada em edição; ausente = adicionar. */
  entry?: MediaEntry;
  onSubmit: (entry: Omit<MediaEntry, "id" | "done">) => void;
};

/** Adicionar ou editar uma ação da Mídia (gaveta no celular, painel à direita no desktop). */
export default function MediaEntryForm({ open, onOpenChange, functions, entry, onSubmit }: Props) {
  const [draft, setDraft] = useState<MediaEntryDraft>({
    functionId: entry?.functionId ?? functions[0]?.id ?? null,
    text: entry?.text ?? "",
    file: entry?.file ?? "",
    colors: entry?.colors ?? [],
  });
  const fn = functions.find((f) => f.id === draft.functionId);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSaveDraft(draft) || draft.functionId === null) return;
    onSubmit({
      functionId: draft.functionId,
      text: draft.text.trim(),
      file: draft.file.trim(),
      colors: fn?.usesColors ? draft.colors : [],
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
