"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TogglePill } from "@/components/ui/toggle-pill";
import { usePointerSort } from "@/hooks/usePointerSort";
import { moveItem, taskSuggestions, type TaskSuggestion } from "@/lib/media-tasks";
import { GripVertical, Palette, Paperclip, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import ColorDot from "./ColorDot";
import ColorPicker from "./ColorPicker";
import type { MediaFunctionItem } from "./useServiceMedia";

/** Uma tarefa no formulário (o ✓ fica com a ação salva; aqui só o que se edita). */
export type MediaTaskDraft = { id: string; text: string; colors: string[]; file: string };

export type MediaEntryDraft = {
  functionId: number | null;
  tasks: MediaTaskDraft[];
};

type Props = {
  functions: MediaFunctionItem[];
  value: MediaEntryDraft;
  onChange: (next: MediaEntryDraft) => void;
  /** Para os ids dos campos não colidirem quando houver mais de um formulário na tela. */
  idPrefix?: string;
  autoFocus?: boolean;
  /** Aviso logo abaixo da escolha da função (ex.: cores que vão sair, junção com outro cartão). */
  notice?: React.ReactNode;
  /** Tarefas já escritas (na liturgia): aparecem como sugestão ao digitar uma tarefa. Sem elas, não há sugestões. */
  suggestions?: TaskSuggestion[];
};

export const newTaskDraft = (): MediaTaskDraft => ({ id: crypto.randomUUID(), text: "", colors: [], file: "" });

/**
 * Os campos do cartão de uma função na Mídia (função e tarefas): iguais na gaveta da aba Mídia e no editor de
 * modelos, que guarda a ação pré-salva. Cada tarefa tem o que fazer, o arquivo (opcional, pelo clipe) e, se a
 * função usa cores, as cores dela; as tarefas se reordenam pela alça.
 */
export default function MediaEntryFields({
  functions,
  value,
  onChange,
  idPrefix = "media",
  autoFocus = false,
  notice,
  suggestions = [],
}: Props) {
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
        {notice}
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
              onChange={(patch) => updateTask(task.id, patch)}
              onToggleColors={() => setOpenColors(openColors === task.id ? null : task.id)}
              onRemove={() => setTasks(tasks.filter((t) => t.id !== task.id))}
              onMove={(from, to) => setTasks(moveItem(tasks, from, to))}
              onEnter={addTask}
              suggest={(text) => taskSuggestions(suggestions, text, { functionId: value.functionId })}
            />
          ))}
        </ol>
        <Button type="button" variant="ghost" onClick={addTask} className="h-11 self-start gap-1 px-2">
          <Plus className="size-4" /> Tarefa
        </Button>
      </div>
    </>
  );
}

const ICON_BUTTON =
  "flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-md px-1.5 text-muted-foreground hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

function TaskRow({
  kind,
  task,
  index,
  count,
  usesColors,
  colorsOpen,
  autoFocus,
  onChange,
  onToggleColors,
  onRemove,
  onMove,
  onEnter,
  suggest,
}: {
  kind: string;
  task: MediaTaskDraft;
  index: number;
  count: number;
  usesColors: boolean;
  colorsOpen: boolean;
  autoFocus: boolean;
  onChange: (patch: Partial<MediaTaskDraft>) => void;
  onToggleColors: () => void;
  onRemove: () => void;
  onMove: (from: number, to: number) => void;
  onEnter: () => void;
  /** Sugestões para o texto digitado (vazio = nenhuma). */
  suggest: (text: string) => TaskSuggestion[];
}) {
  const rowRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  // O campo do arquivo aparece pelo clipe, ou já aberto quando a tarefa tem arquivo.
  const [fileOpen, setFileOpen] = useState(task.file !== "");
  const n = index + 1;
  // Sugestões enquanto o campo tem foco: vazio, as tarefas da função; digitando, as que contêm o texto. Num campo já
  // preenchido (editar), só depois de digitar. Escolher ou Esc fecham até a próxima digitação.
  const [focused, setFocused] = useState(false);
  const [typing, setTyping] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const options = focused && !dismissed && (typing || task.text.trim() === "") ? suggest(task.text) : [];
  const open = options.length > 0;

  // Esc com sugestões abertas fecha só a lista. A gaveta escuta o Esc no documento (na captura, antes do campo),
  // então a escuta fica na janela, que vem antes.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key !== "Escape" || target?.getAttribute("aria-controls") !== listId) return;
      e.stopPropagation();
      e.preventDefault();
      setDismissed(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, listId]);

  function choose(s: TaskSuggestion) {
    onChange({ text: s.text, colors: usesColors ? [...s.colors] : task.colors, file: s.file });
    if (s.file) setFileOpen(true);
    setTyping(false);
    setDismissed(true);
    setActive(-1);
  }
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
            aria-label={`Reordenar a tarefa ${n}. Use as setas para cima e para baixo para mover.`}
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
          aria-label={`Tarefa ${n}`}
          placeholder={index === 0 ? "Ex.: subir o playback" : `Tarefa ${n}`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            onChange({ text: e.target.value });
            setTyping(true);
            setDismissed(false);
            setActive(-1);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setTyping(false);
            setDismissed(false);
          }}
          onKeyDown={(e) => {
            // Com sugestões abertas: setas escolhem, Enter usa a marcada, Esc fecha.
            if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              setActive((a) => (e.key === "ArrowDown" ? (a + 1) % options.length : (a <= 0 ? options.length : a) - 1));
              return;
            }
            if (open && active >= 0 && e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              choose(options[active]);
              return;
            }
            // Enter cria a próxima tarefa, sem enviar o formulário.
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (task.text.trim() || task.file.trim()) onEnter();
            }
          }}
          className="h-11 flex-1"
        />
        <button
          type="button"
          onClick={() => setFileOpen(!fileOpen)}
          aria-expanded={fileOpen}
          aria-label={`Arquivo da tarefa ${n}${task.file ? `: ${task.file}` : ""}`}
          className={`ml-1 ${ICON_BUTTON} ${task.file ? "text-foreground" : ""}`}
        >
          <Paperclip className="size-4" />
        </button>
        {usesColors && (
          <button
            type="button"
            onClick={onToggleColors}
            aria-expanded={colorsOpen}
            aria-label={`Cores da tarefa ${n}${task.colors.length ? ` (${task.colors.length})` : ""}`}
            className={ICON_BUTTON}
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
            aria-label={`Remover a tarefa ${n}`}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {open && (
        // Na própria gaveta, logo abaixo do campo (sem balão em portal: a gaveta bloqueia eventos fora dela).
        <ul
          id={listId}
          role="listbox"
          aria-label="Tarefas já escritas"
          className={`flex flex-col overflow-hidden rounded-md border border-border bg-background py-1 shadow-sm ${count > 1 ? "ml-8" : ""}`}
        >
          {options.map((s, i) => (
            <li
              key={`${s.text}|${s.file}|${s.colors.join(",")}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, para o campo não perder o foco (e as sugestões não fecharem) antes da escolha
              onMouseDown={(e) => {
                e.preventDefault();
                choose(s);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2 ${i === active ? "bg-muted/40" : ""}`}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm leading-5 text-foreground">{s.text}</span>
                <span className="truncate text-xs leading-4 text-muted-foreground">
                  {s.where}
                  {s.file ? ` · ${s.file}` : ""}
                </span>
              </span>
              {s.colors.length > 0 && (
                <span className="flex shrink-0 items-center gap-0.5">
                  {s.colors.slice(0, 3).map((c) => (
                    <ColorDot key={c} value={c} decorative className="size-3" />
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {fileOpen && (
        <div className={`flex flex-col gap-1 ${count > 1 ? "pl-8" : ""}`}>
          <Input
            value={task.file}
            maxLength={200}
            aria-label={`Arquivo da tarefa ${n} (só o nome)`}
            placeholder="Nome do arquivo. Ex.: slide-retiro.png"
            onChange={(e) => onChange({ file: e.target.value })}
            className="h-11"
          />
        </div>
      )}
      {usesColors && colorsOpen && (
        <ColorPicker value={task.colors} onChange={(colors) => onChange({ colors })} onClose={onToggleColors} />
      )}
    </li>
  );
}

/** Tarefas preenchidas (texto ou arquivo); as em branco são ignoradas ao salvar. */
export const filledTasks = (d: MediaEntryDraft) => d.tasks.filter((t) => t.text.trim() || t.file.trim());

/** Pode salvar? Precisa de função e de alguma tarefa com texto ou arquivo. */
export const canSaveDraft = (d: MediaEntryDraft) => d.functionId !== null && filledTasks(d).length > 0;
