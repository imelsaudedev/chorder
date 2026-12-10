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
import { usePointerSort } from "@/hooks/usePointerSort";
import { entryTasks, taskProgress } from "@/lib/media-tasks";
import type { MediaEntry, MediaTask } from "@/schemas/service-media";
import { ArrowLeft, ArrowRight, Check, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useRef } from "react";
import ColorDot from "./ColorDot";
import { fileIcon } from "./entryIcon";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  entry: MediaEntry;
  fn: MediaFunctionItem | undefined;
  /** Quem está na equipe do dia nesta função: as fotos aparecem no cabeçalho do cartão. */
  crew: LeaderPerson[];
  canEdit: boolean;
  onToggleTask: (taskId: string) => void;
  /** Reordena as tarefas do cartão (índices de "tirar e inserir"). */
  onMoveTask: (from: number, to: number) => void;
  onEdit: () => void;
  onRemove: () => void;
  /** Comentários da tarefa (botão e conversa), no fim da linha dela. */
  renderComments?: (task: MediaTask) => React.ReactNode;
  /**
   * Reordenar os cartões do item, numa grade: o cartão arrasta pelo cabeçalho e pelas bordas, sem alça (no toque,
   * segurando); tocar numa tarefa arrasta a tarefa. `index` e `count` são a posição entre os cartões visíveis;
   * `onMoveBy` é o "Mover para antes/depois" do menu e o Alt+setas do teclado.
   */
  sort?: { kind: string; index: number; count: number; onMove: (from: number, to: number) => void; onMoveBy: (delta: -1 | 1) => void };
};

function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

/**
 * O cartão de uma função num item do roteiro (um por função; ficam lado a lado). Fundo e borda são um tom leve da
 * cor da função. No cabeçalho, a etiqueta da função (só informativa; a troca fica na gaveta), as fotos da equipe do dia, o
 * progresso (`2/3`, quando há mais de uma tarefa) e editar/remover. Embaixo, as tarefas, cada uma com o seu ✓, as
 * cores e o arquivo; quem edita reordena arrastando a tarefa (no toque, segurando) ou com Alt+↑/↓.
 */
export default function MediaEntryCard({
  entry,
  fn,
  crew,
  canEdit,
  onToggleTask,
  onMoveTask,
  onEdit,
  onRemove,
  renderComments,
  sort,
}: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const sortable = canEdit && !!sort && sort.count > 1;
  usePointerSort({
    kind: sort?.kind ?? "media-cards-off",
    itemRef: cardRef,
    handleRef: sortable ? cardRef : { current: null },
    onMove: (from, to) => sort?.onMove(from.index, to.index),
    wholeItem: true,
    grid: true,
  });
  const tasks = entryTasks(entry);
  const progress = taskProgress(tasks);
  const allDone = tasks.length > 0 && progress.done === progress.total;
  const color = fn?.color ?? "#6b7280";
  const name = fn?.name ?? "Sem função";
  const kind = `media-tasks-${entry.id}`;
  // Ícone do arquivo na cor da função, legível nos dois temas (o mesmo cálculo do `Tag`)
  const iconStyle = { "--ic": readableTint(color).foreground, "--ic-dark": readableTintDark(color).foreground } as React.CSSProperties;

  return (
    <div
      ref={cardRef}
      data-testid="media-entry"
      data-sort-item={sortable ? sort!.kind : undefined}
      tabIndex={sortable ? 0 : undefined}
      aria-keyshortcuts={sortable ? "Alt+ArrowLeft Alt+ArrowRight" : undefined}
      onKeyDown={(e) => {
        // Teclado: Alt+setas move o cartão, como o arrastar (←/↑ para antes, →/↓ para depois).
        if (!sortable || !e.altKey) return;
        const delta = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
        if (!delta) return;
        e.preventDefault();
        sort!.onMoveBy(delta);
      }}
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 12%, var(--background))`,
        borderColor: `color-mix(in srgb, ${color} 30%, var(--background))`,
      }}
      // Medidas: cartão com 6px em volta; cabeçalho e linhas com 4px; texto a 10px da borda; 8px entre os cartões
      className={`flex min-w-0 flex-col gap-1 rounded-lg border p-1.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
        sortable ? "select-none [-webkit-touch-callout:none]" : ""
      }`}
    >
      {/* 4px em cima, como as linhas das tarefas: o nome fica a 10px da borda em cima e nas laterais */}
      <div className={`flex min-w-0 items-center gap-2 px-1 pt-1 ${sortable ? "cursor-grab active:cursor-grabbing" : ""}`}>
        {/* Nome da função, só informativo (trocar fica na gaveta de Editar), sem caixa e na fonte das tarefas
            (14/20). A bolinha fica centrada numa coluna de 16px, a da caixa de ✓; o nome, alinhado ao texto delas. */}
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold leading-5 text-foreground">
          <span className="flex w-4 shrink-0 justify-center">
            <Dot color={color} />
          </span>
          <span className="truncate">{name}</span>
        </span>
        {crew.length > 0 && (
          <>
            <LeaderAvatars people={crew} />
            <span className="sr-only">Equipe: {crew.map((p) => p.name).join(", ")}</span>
          </>
        )}
        <span className="flex-1" />
        {tasks.length > 1 && (
          <span
            className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${allDone ? "text-success-text" : "text-muted-foreground"}`}
            aria-label={`${progress.done} de ${progress.total} tarefas feitas`}
          >
            {allDone && <Check className="size-3.5" aria-hidden="true" />}
            {progress.done}/{progress.total}
          </span>
        )}
        {canEdit && (
          <>
            {/* A partir de `sm`: Editar e Remover direto no cabeçalho; no celular, num menu ⋮ */}
            <div className="-my-1 flex shrink-0 items-center max-sm:hidden">
              <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={onEdit} aria-label={`Editar ${name}`}>
                <Pencil />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-destructive"
                onClick={onRemove}
                aria-label={`Remover ${name}`}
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
                {sortable && (
                  <>
                    <DropdownMenuItem disabled={sort!.index === 0} onClick={() => sort!.onMoveBy(-1)} className="cursor-pointer gap-2">
                      <ArrowLeft className="size-4" aria-hidden="true" /> Mover para antes
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={sort!.index === sort!.count - 1}
                      onClick={() => sort!.onMoveBy(1)}
                      className="cursor-pointer gap-2"
                    >
                      <ArrowRight className="size-4" aria-hidden="true" /> Mover para depois
                    </DropdownMenuItem>
                  </>
                )}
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

      {/* Sem gap: o preenchimento de 4px de cada linha já dá 8px entre os textos */}
      <ul aria-label={`Tarefas de ${name}`} data-sort-list={kind} className="flex flex-col">
        {tasks.map((task, index) => (
          <TaskLine
            key={task.id}
            task={task}
            index={index}
            count={tasks.length}
            kind={kind}
            color={color}
            iconStyle={iconStyle}
            canEdit={canEdit}
            onToggle={() => onToggleTask(task.id)}
            onMove={onMoveTask}
            comments={renderComments?.(task)}
          />
        ))}
      </ul>
    </div>
  );
}

function TaskLine({
  task,
  index,
  count,
  kind,
  color,
  iconStyle,
  canEdit,
  onToggle,
  onMove,
  comments,
}: {
  comments?: React.ReactNode;
  task: MediaTask;
  index: number;
  count: number;
  kind: string;
  color: string;
  iconStyle: React.CSSProperties;
  canEdit: boolean;
  onToggle: () => void;
  onMove: (from: number, to: number) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const sortable = canEdit && count > 1;
  // Sem alça: a linha inteira arrasta (no toque, segurando); a caixa e o texto continuam marcando.
  usePointerSort({
    kind,
    itemRef: ref,
    handleRef: sortable ? ref : { current: null },
    onMove: (from, to) => onMove(from.index, to.index),
    wholeItem: true,
  });
  const FileIcon = fileIcon(task.file);
  const label = task.text || task.file;

  return (
    <li
      ref={ref}
      // A central de conversas rola até a tarefa e a destaca por aqui.
      data-media-task={task.id}
      data-sort-item={sortable ? kind : undefined}
      tabIndex={sortable ? 0 : undefined}
      aria-keyshortcuts={sortable ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
      onKeyDown={(e) => {
        // Teclado: Alt+↑/↓ move a tarefa, como o arrastar.
        if (!sortable || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        e.stopPropagation(); // move a tarefa, não o cartão
        const to = e.key === "ArrowUp" ? index - 1 : index + 1;
        if (to >= 0 && to < count) onMove(index, to);
      }}
      className={`group/task flex min-w-0 items-start gap-2 rounded-md p-1 transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
        canEdit ? "hover:bg-foreground/[0.045] [@media(hover:none)]:hover:bg-transparent" : ""
      } ${sortable ? "select-none [-webkit-touch-callout:none]" : ""}`}
    >
      {/* Quem só lê vê a caixa desabilitada (estado, não ação) */}
      {/* Caixa de 16px alinhada à primeira linha do texto (20px); alvo de toque de 32px em volta */}
      <CheckButton
        checked={task.done}
        color={color}
        size="sm"
        disabled={!canEdit}
        className="mt-0.5"
        onClick={onToggle}
        aria-label={`${label}: ${task.done ? (canEdit ? "marcar como pendente" : "feita") : canEdit ? "marcar como feita" : "pendente"}`}
      />
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        {task.colors.map((c) => (
          <ColorDot key={c} value={c} />
        ))}
        {task.text && (
          <span
            onClick={canEdit ? onToggle : undefined}
            className={`min-w-0 break-words text-sm leading-5 ${canEdit ? "cursor-pointer" : ""} ${task.done ? "text-muted-foreground line-through" : "text-foreground"}`}
          >
            {task.text}
          </span>
        )}
        {task.file && (
          <span
            className={`inline-flex max-w-full items-center gap-1 rounded-sm border border-border bg-background/70 px-1.5 text-xs leading-5 ${task.done ? "text-muted-foreground" : "text-foreground"}`}
          >
            <FileIcon aria-hidden="true" style={iconStyle} className="size-3.5 shrink-0 text-(--ic) dark:text-(--ic-dark)" />
            <span className="sr-only">Arquivo: </span>
            <span className="truncate">{task.file}</span>
          </span>
        )}
      </span>
      {comments && <span className="ml-auto flex h-5 shrink-0 items-center">{comments}</span>}
    </li>
  );
}
