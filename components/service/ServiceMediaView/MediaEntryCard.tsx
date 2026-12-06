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
import type { MediaEntry } from "@/schemas/service-media";
import { ArrowDown, ArrowUp, Check, ChevronDown, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useRef } from "react";
import ColorDot from "./ColorDot";
import { fileIcon } from "./entryIcon";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  entry: MediaEntry;
  fn: MediaFunctionItem | undefined;
  functions: MediaFunctionItem[];
  /** Quem está na equipe do dia nesta função: as fotos aparecem entre a etiqueta e o texto. */
  crew: LeaderPerson[];
  canEdit: boolean;
  onChangeFunction: (functionId: number) => void;
  /** Marca ou desmarca uma tarefa; sem `taskId`, a ação de só arquivo (que não tem tarefas). */
  onToggleDone: (taskId?: string) => void;
  onEdit: () => void;
  onRemove: () => void;
  /**
   * Reordenar as ações da mesma chave: o cartão inteiro arrasta (sem alça; no toque, segurando). `index` e
   * `count` são a posição entre os cartões visíveis; `onMoveBy` é o "Mover para cima/baixo" do menu e do teclado.
   */
  sort?: { kind: string; index: number; count: number; onMove: (from: number, to: number) => void; onMoveBy: (delta: -1 | 1) => void };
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
export default function MediaEntryCard({ entry, fn, functions, crew, canEdit, onChangeFunction, onToggleDone, onEdit, onRemove, sort }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  usePointerSort({
    kind: sort?.kind ?? "media-entry-off",
    itemRef: cardRef,
    // Sem alça: o cartão inteiro arrasta; quem não edita ou não pode reordenar não arrasta nada.
    handleRef: canEdit && sort ? cardRef : { current: null },
    onMove: (from, to) => sort?.onMove(from.index, to.index),
    wholeItem: true,
  });
  const tasks = entryTasks(entry);
  const many = tasks.length > 1;
  const single = tasks[0];
  const progress = taskProgress(tasks);
  const allDone = tasks.length > 0 ? progress.done === progress.total : entry.done;
  const color = fn?.color ?? "#6b7280";
  const name = fn?.name ?? "Sem função";
  const FileIcon = fileIcon(entry.file);
  // Ícone na cor da função, legível nos dois temas (o mesmo cálculo do `Tag`)
  const iconStyle = { "--ic": readableTint(color).foreground, "--ic-dark": readableTintDark(color).foreground } as React.CSSProperties;
  return (
    <div
      ref={cardRef}
      data-testid="media-entry"
      data-sort-item={sort?.kind}
      tabIndex={canEdit && sort ? 0 : undefined}
      aria-keyshortcuts={canEdit && sort ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
      onKeyDown={(e) => {
        // Teclado: Alt+↑/↓ move a ação, como o arrastar.
        if (!canEdit || !sort || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        sort.onMoveBy(e.key === "ArrowUp" ? -1 : 1);
      }}
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 12%, var(--background))`,
        borderColor: `color-mix(in srgb, ${color} 30%, var(--background))`,
      }}
      className={`flex items-start rounded-lg border py-2 pl-1.5 pr-1.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
        canEdit && sort ? "select-none [-webkit-touch-callout:none]" : ""
      }`}
    >
      {/* Uma tarefa (ou só arquivo): a caixa é da ação. Várias: cada tarefa tem a sua, embaixo.
          Quem só lê vê a caixa desabilitada (estado, não ação). */}
      {!many && (
        <CheckButton
          checked={allDone}
          color={color}
          disabled={!canEdit}
          className="-my-1"
          onClick={() => onToggleDone(single?.id)}
          aria-label={allDone ? (canEdit ? "Marcar como pendente" : "Feito") : canEdit ? "Marcar como feito" : "Pendente"}
        />
      )}
      {/* caixa → etiqueta: 8px: 4px do alvo do check + 4px */}
      <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${many ? "pl-1.5" : "pl-1 sm:flex-row sm:items-start sm:gap-3"}`}>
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
          {!many && single?.colors.map((c) => <ColorDot key={c} value={c} />)}
          {crew.length > 0 && (
            <>
              <LeaderAvatars people={crew} />
              <span className="sr-only">Equipe: {crew.map((p) => p.name).join(", ")}</span>
            </>
          )}
          {many && (
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${allDone ? "text-success-text" : "text-muted-foreground"}`}
              aria-label={`${progress.done} de ${progress.total} tarefas feitas`}
            >
              {allDone && <Check className="size-3.5" aria-hidden="true" />}
              {progress.done}/{progress.total}
            </span>
          )}
        </div>
        {/* A ação: o que fazer (caption do DS, 14px) e, se houver, o arquivo a usar numa etiqueta com o ícone do tipo,
            na cor da função. Como o rótulo de um checkbox, clicar no texto também marca (quem edita). */}
        {(!many || entry.file) && (
        <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 sm:py-0.5">
          {!many && single && (
            <span
              onClick={canEdit ? () => onToggleDone(single.id) : undefined}
              className={`min-w-0 break-words text-sm leading-5 ${canEdit ? "cursor-pointer" : ""} ${allDone ? "text-muted-foreground line-through" : "text-foreground"}`}
            >
              {single.text}
            </span>
          )}
          {entry.file && (
            <span
              className={`inline-flex max-w-full items-center gap-1 rounded-sm border border-border bg-background/70 px-1.5 text-xs leading-5 ${allDone ? "text-muted-foreground" : "text-foreground"}`}
            >
              <FileIcon
                aria-hidden="true"
                style={iconStyle}
                className="size-3.5 shrink-0 text-(--ic) dark:text-(--ic-dark)"
              />
              <span className="sr-only">Arquivo: </span>
              <span className="truncate">{entry.file}</span>
            </span>
          )}
        </div>
        )}
        {many && (
          <ul aria-label="Tarefas" className="flex flex-col gap-1.5 pt-0.5">
            {tasks.map((t) => (
              <li key={t.id} className="-ml-1.5 flex items-start">
                <CheckButton
                  checked={t.done}
                  color={color}
                  disabled={!canEdit}
                  className="-my-1"
                  onClick={() => onToggleDone(t.id)}
                  aria-label={`${t.text}: ${t.done ? (canEdit ? "marcar como pendente" : "feita") : canEdit ? "marcar como feita" : "pendente"}`}
                />
                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 pl-1">
                  <span
                    onClick={canEdit ? () => onToggleDone(t.id) : undefined}
                    className={`min-w-0 break-words text-sm leading-5 ${canEdit ? "cursor-pointer" : ""} ${t.done ? "text-muted-foreground line-through" : "text-foreground"}`}
                  >
                    {t.text}
                  </span>
                  {t.colors.map((c) => (
                    <ColorDot key={c} value={c} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {canEdit && (
        <>
          {/* A partir de `sm`: Editar e Remover direto na tira; no celular, num menu ⋮ (menos botões no espaço apertado) */}
          <div className="-my-1 flex shrink-0 items-start max-sm:hidden">
            <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={onEdit} aria-label="Editar">
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-destructive"
              onClick={onRemove}
              aria-label="Remover"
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
              {sort && sort.count > 1 && (
                <>
                  <DropdownMenuItem disabled={sort.index === 0} onClick={() => sort.onMoveBy(-1)} className="cursor-pointer gap-2">
                    <ArrowUp className="size-4" aria-hidden="true" /> Mover para cima
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={sort.index === sort.count - 1}
                    onClick={() => sort.onMoveBy(1)}
                    className="cursor-pointer gap-2"
                  >
                    <ArrowDown className="size-4" aria-hidden="true" /> Mover para baixo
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
  );
}
