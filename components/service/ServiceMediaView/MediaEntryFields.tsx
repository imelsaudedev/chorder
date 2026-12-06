"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TogglePill } from "@/components/ui/toggle-pill";
import { usePointerSort } from "@/hooks/usePointerSort";
import { moveItem } from "@/lib/media-tasks";
import { GripVertical, Palette, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import ColorDot from "./ColorDot";
import ColorPicker from "./ColorPicker";
import type { MediaFunctionItem } from "./useServiceMedia";

/** Uma tarefa no formulário (o ✓ fica com a ação salva; aqui só o que se edita). */
export type MediaTaskDraft = { id: string; text: string; colors: string[] };

export type MediaEntryDraft = {
  functionId: number | null;
  file: string;
  tasks: MediaTaskDraft[];
};

type Props = {
  functions: MediaFunctionItem[];
  value: MediaEntryDraft;
  onChange: (next: MediaEntryDraft) => void;
  /** Para os ids dos campos não colidirem quando houver mais de um formulário na tela. */
  idPrefix?: string;
  autoFocus?: boolean;
};

export const newTaskDraft = (): MediaTaskDraft => ({ id: crypto.randomUUID(), text: "", colors: [] });

/**
 * Os campos de uma ação da Mídia (função, tarefas, arquivo opcional): iguais na gaveta da aba Mídia e no editor
 * de modelos, que guarda a ação pré-salva. Cada tarefa tem o que fazer e, se a função usa cores, as cores dela;
 * as tarefas se reordenam pela alça.
 */
export default function MediaEntryFields({ functions, value, onChange, idPrefix = "media", autoFocus = false }: Props) {
  const fn = functions.find((f) => f.id === value.functionId);
  const set = (patch: Partial<MediaEntryDraft>) => onChange({ ...value, ...patch });
  const tasks = value.tasks.length > 0 ? value.tasks : [newTaskDraft()];
  const setTasks = (next: MediaTaskDraft[]) => set({ tasks: next });
  const [openColors, setOpenColors] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  function updateTask(id: string, patch: Partial<MediaTaskDraft>) {
    setTasks(tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function addTask() {
    const t = newTaskDraft();
    setTasks([...tasks, t]);
    setFocusId(t.id);
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label id={`${idPrefix}-function`}>Função</Label>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-function`} className="flex flex-wrap gap-1.5">
          {functions.map((f) => (
            <TogglePill key={f.id} role="radio" pressed={value.functionId === f.id} color={f.color} onClick={() => set({ functionId: f.id })}>
              {f.name}
            </TogglePill>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label id={`${idPrefix}-tasks`}>O que fazer</Label>
        <ol aria-labelledby={`${idPrefix}-tasks`} data-sort-list={`${idPrefix}-task`} className="flex flex-col gap-2">
          {tasks.map((task, index) => (
            <TaskRow
              key={task.id}
              kind={`${idPrefix}-task`}
              task={task}
              index={index}
              count={tasks.length}
              usesColors={!!fn?.usesColors}
              colorsOpen={openColors === task.id}
              autoFocus={(autoFocus && index === 0 && tasks.length === 1) || focusId === task.id}
              onText={(text) => updateTask(task.id, { text })}
              onColors={(colors) => updateTask(task.id, { colors })}
              onToggleColors={() => setOpenColors(openColors === task.id ? null : task.id)}
              onRemove={() => setTasks(tasks.filter((t) => t.id !== task.id))}
              onMove={(from, to) => setTasks(moveItem(tasks, from, to))}
              onEnter={addTask}
            />
          ))}
        </ol>
        <Button type="button" variant="ghost" onClick={addTask} className="h-11 self-start gap-1 px-2">
          <Plus className="size-4" /> Tarefa
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-file`}>Arquivo (opcional)</Label>
        <Input
          id={`${idPrefix}-file`}
          className="h-11"
          value={value.file}
          maxLength={200}
          placeholder="Ex.: slide-retiro.png"
          onChange={(e) => set({ file: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">Só o nome: o arquivo em si não é guardado aqui.</p>
      </div>
    </>
  );
}

function TaskRow({
  kind,
  task,
  index,
  count,
  usesColors,
  colorsOpen,
  autoFocus,
  onText,
  onColors,
  onToggleColors,
  onRemove,
  onMove,
  onEnter,
}: {
  kind: string;
  task: MediaTaskDraft;
  index: number;
  count: number;
  usesColors: boolean;
  colorsOpen: boolean;
  autoFocus: boolean;
  onText: (text: string) => void;
  onColors: (colors: string[]) => void;
  onToggleColors: () => void;
  onRemove: () => void;
  onMove: (from: number, to: number) => void;
  onEnter: () => void;
}) {
  const rowRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  usePointerSort({ kind, itemRef: rowRef, handleRef, onMove: (from, to) => onMove(from.index, to.index) });

  function onHandleKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const to = e.key === "ArrowUp" ? index - 1 : index + 1;
    if (to >= 0 && to < count) onMove(index, to);
  }

  return (
    <li ref={rowRef} data-sort-item={kind} className="flex flex-col gap-2">
      <div className="flex items-center">
        {count > 1 && (
          <div
            ref={handleRef}
            role="button"
            tabIndex={0}
            // a gaveta não deve entender o arraste como "puxar para fechar"
            data-vaul-no-drag
            aria-label={`Reordenar a tarefa ${index + 1}. Use as setas para cima e para baixo para mover.`}
            onKeyDown={onHandleKey}
            className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground active:cursor-grabbing focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <GripVertical className="size-5" />
          </div>
        )}
        <Input
          value={task.text}
          maxLength={300}
          autoFocus={autoFocus}
          aria-label={`Tarefa ${index + 1}`}
          placeholder={index === 0 ? "Ex.: subir o playback" : `Tarefa ${index + 1}`}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            // Enter cria a próxima tarefa, sem enviar o formulário.
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (task.text.trim()) onEnter();
            }
          }}
          className="h-11 flex-1"
        />
        {usesColors && (
          <button
            type="button"
            onClick={onToggleColors}
            aria-expanded={colorsOpen}
            aria-label={`Cores da tarefa ${index + 1}${task.colors.length ? ` (${task.colors.length})` : ""}`}
            className="ml-1 flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-md px-1.5 text-muted-foreground hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {task.colors.length === 0 ? (
              <Palette className="size-5" />
            ) : (
              task.colors.slice(0, 3).map((c) => <ColorDot key={c} value={c} decorative className="size-4" />)
            )}
            {task.colors.length > 3 && <span className="text-xs">+{task.colors.length - 3}</span>}
          </button>
        )}
        {count > 1 && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remover a tarefa ${index + 1}`}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {usesColors && colorsOpen && <ColorPicker value={task.colors} onChange={onColors} onClose={onToggleColors} />}
    </li>
  );
}

/** Tarefas preenchidas (as em branco são ignoradas ao salvar). */
export const filledTasks = (d: MediaEntryDraft) => d.tasks.filter((t) => t.text.trim().length > 0);

/** Pode salvar? Precisa de função e de alguma tarefa ou do arquivo. */
export const canSaveDraft = (d: MediaEntryDraft) =>
  d.functionId !== null && (filledTasks(d).length > 0 || d.file.trim().length > 0);
