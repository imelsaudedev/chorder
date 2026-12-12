"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { entryTasks, pasteTasks, type TaskSuggestion } from "@/lib/media-tasks";
import type { MediaEntry, MediaTask } from "@/schemas/service-media";
import { ClipboardPaste } from "lucide-react";
import { useState } from "react";
import MediaEntryFields, { canSaveDraft, filledTasks, newTaskDraft, type MediaEntryDraft } from "./MediaEntryFields";
import type { MediaFunctionItem } from "./useServiceMedia";

export type MediaEntryValues = { functionId: number; tasks: MediaTask[] };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  functions: MediaFunctionItem[];
  /** Cartão em edição; ausente = nova ação. */
  entry?: MediaEntry;
  /** Função já marcada numa ação nova (a primeira que o item ainda não tem). */
  defaultFunctionId?: number | null;
  /** Funções dos outros cartões do item: escolher uma delas junta as tarefas ao cartão dela (com aviso). */
  functionsInItem?: number[];
  onSubmit: (values: MediaEntryValues) => void;
  /** Tarefas copiadas de um cartão ("Copiar tarefas" no ⋮): numa ação nova, o botão Colar as traz para a gaveta. */
  copied?: { from: string; functionId: number; tasks: MediaTask[] } | null;
  /** Tarefas já escritas na liturgia, sugeridas ao digitar. */
  suggestions?: TaskSuggestion[];
};

/**
 * Nova ação ou edição do cartão de uma função (gaveta no celular, painel à direita no desktop). Uma ação nova
 * numa função que o item já tem entra como tarefas no cartão dela (quem decide é a aba Mídia, ao salvar).
 */
export default function MediaEntryForm({
  open,
  onOpenChange,
  functions,
  entry,
  defaultFunctionId,
  functionsInItem = [],
  onSubmit,
  copied,
  suggestions,
}: Props) {
  const existing = entry ? entryTasks(entry) : [];
  const [draft, setDraft] = useState<MediaEntryDraft>({
    functionId: entry?.functionId ?? defaultFunctionId ?? functions[0]?.id ?? null,
    tasks:
      existing.length > 0 ? existing.map(({ id, text, colors, file }) => ({ id, text, colors, file })) : [newTaskDraft()],
  });
  const [pasted, setPasted] = useState(false);
  const fn = functions.find((f) => f.id === draft.functionId);

  /**
   * Colar: a função do cartão copiado e as tarefas dele (ids novos, sem repetir as que já estão na gaveta), para
   * ajustar antes de salvar (trocar uma cor, o texto). As tarefas em branco saem.
   */
  function paste() {
    if (!copied) return;
    const current = filledTasks(draft).map((t) => ({ ...t, done: false }));
    const { added } = pasteTasks(current, copied.tasks, { usesColors: true });
    const functionId = functions.some((f) => f.id === copied.functionId) ? copied.functionId : draft.functionId;
    const tasks = [...current, ...added].map(({ id, text, colors, file }) => ({ id, text, colors, file }));
    setDraft({ functionId, tasks: tasks.length > 0 ? tasks : [newTaskDraft()] });
    setPasted(true);
  }
  // Avisos só quando se aplicam: cores que vão sair (função sem cores) e junção com outro cartão do item.
  const losesColors = !!fn && !fn.usesColors && draft.tasks.some((t) => t.colors.length > 0);
  const mergesInto = !!fn && functionsInItem.includes(fn.id);
  const notice = (losesColors || mergesInto) && (
    <div role="status" className="flex flex-col gap-1 rounded-md border border-warning-border bg-warning-subtle px-3 py-2 text-sm text-warning-text">
      {mergesInto && <p>Este item já tem um cartão de {fn!.name}: as tarefas vão para ele.</p>}
      {losesColors && <p>{fn!.name} não usa cores: as cores das tarefas saem ao salvar.</p>}
    </div>
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSaveDraft(draft) || draft.functionId === null) return;
    // Cada tarefa que já existia mantém o seu ✓; as em branco ficam de fora.
    const doneById = new Map(existing.map((t) => [t.id, t.done]));
    onSubmit({
      functionId: draft.functionId,
      tasks: filledTasks(draft).map((t) => ({
        id: t.id,
        text: t.text.trim(),
        colors: fn?.usesColors ? t.colors : [],
        file: t.file.trim(),
        done: doneById.get(t.id) ?? false,
      })),
    });
    onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={entry ? "Editar ação" : "Nova ação"}>
      {/* Com muitas tarefas o conteúdo rola e o rodapé (Salvar) fica sempre à vista. */}
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-4">
          {!entry && copied && !pasted && (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={paste}>
              <ClipboardPaste aria-hidden="true" />
              Colar {copied.tasks.length === 1 ? "1 tarefa" : `${copied.tasks.length} tarefas`} de {copied.from}
            </Button>
          )}
          <MediaEntryFields
            functions={functions}
            value={draft}
            onChange={setDraft}
            notice={notice}
            suggestions={suggestions}
            autoFocus
          />
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={!canSaveDraft(draft)}>Salvar</Button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
