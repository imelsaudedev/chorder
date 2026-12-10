"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, continuesPrevious, formatCommentTime, type MediaCommentView } from "@/lib/media-comments";
import { cn } from "@/lib/utils";
import { ArrowUp, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

/** Coluna da foto: 24px de foto + 8px até o texto. Comentários agrupados recuam o mesmo tanto. */
const AVATAR_COL = "w-6";

/**
 * A conversa de uma tarefa: os comentários e o campo para responder. Comentários seguidos da mesma pessoa em
 * poucos minutos aparecem juntos, sem repetir foto e nome (`continuesPrevious`). Editar e apagar ficam no menu ⋯
 * de cada comentário (aparece ao passar o mouse; sempre visível no toque). Apagar pede confirmação na própria
 * linha. O envio fica dentro do campo (azul quando há texto); Enter envia, Shift+Enter quebra a linha.
 */
export default function CommentThread({
  comments,
  onSend,
  onEdit,
  onDelete,
  fill = false,
  autoFocus = false,
}: {
  comments: MediaCommentView[];
  /** Ocupa a altura que houver (painel da central) em vez de limitar a lista a ~288px (balão). */
  fill?: boolean;
  /** Foco no campo ao abrir (conversa nova, no computador). */
  autoFocus?: boolean;
  onSend: (body: string) => Promise<boolean>;
  onEdit: (id: number, body: string) => Promise<boolean>;
  onDelete: (id: number) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const pad = fill ? "px-4" : "px-3";
  const empty = comments.length === 0;

  // Mensagem nova: rola a lista (só ela, nunca a página) até o fim da conversa.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [comments.length]);

  async function send() {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    if (await onSend(body)) setDraft("");
    setBusy(false);
  }

  async function saveEdit() {
    if (!editing || !editing.body.trim()) return;
    if (await onEdit(editing.id, editing.body.trim())) setEditing(null);
  }

  const canSend = !!draft.trim() && !busy;

  return (
    <div className={cn("flex min-h-0 flex-col", fill && "flex-1")}>
      {!empty && (
        <div
          ref={listRef}
          className={cn("flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto", pad, fill ? "flex-1 py-4" : "max-h-80 py-3")}
        >
          {comments.map((c, i) => {
            const grouped = continuesPrevious(comments[i - 1], c);
            const actions = editing?.id !== c.id && confirming !== c.id && (c.mine || c.canDelete);
            return (
              <div key={c.id} className={cn("group/comment relative flex gap-2", i > 0 && (grouped ? "mt-1" : "mt-4"))}>
                <div className={cn(AVATAR_COL, "shrink-0")}>
                  {!grouped && (
                    <Avatar className="size-6">
                      {c.author.image && <AvatarImage src={c.author.image} alt="" />}
                      <AvatarFallback className="bg-secondary/15 text-[10px] font-medium text-secondary">{initialsOf(c.author.name)}</AvatarFallback>
                    </Avatar>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {!grouped && (
                    // Nome e hora na altura da foto (24px); o ⋯ ocupa o canto, então a linha deixa espaço para ele.
                    <div className="flex h-6 items-baseline gap-1.5 pr-7 pt-0.5 text-xs">
                      <span className="truncate text-sm font-semibold">{c.author.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {formatCommentTime(c.createdAt)}
                        {c.editedAt && " · editado"}
                      </span>
                    </div>
                  )}
                  {editing?.id === c.id ? (
                    <div className="flex flex-col gap-1.5">
                      <Textarea
                        aria-label="Editar comentário"
                        value={editing.body}
                        maxLength={COMMENT_MAX}
                        rows={2}
                        // O Textarea do kit cresce com o conteúdo (field-sizing), também para os lados: aqui só para baixo
                        className="max-h-40 min-w-0 max-w-full [overflow-wrap:anywhere]"
                        autoFocus
                        onChange={(e) => setEditing({ id: c.id, body: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditing(null);
                          } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void saveEdit();
                          }
                        }}
                      />
                      <div className="flex gap-1.5">
                        <Button type="button" size="sm" variant="secondary" onClick={saveEdit} disabled={!editing.body.trim()}>
                          Salvar
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    // `overflow-wrap: anywhere` (e não só break-words): um link ou palavra longa quebra e não alarga o balão
                    <p className={cn("whitespace-pre-wrap text-sm leading-5 [overflow-wrap:anywhere]", grouped && "pr-7")}>
                      {c.body}
                      {grouped && c.editedAt && <span className="text-xs text-muted-foreground"> · editado</span>}
                    </p>
                  )}
                  {confirming === c.id && (
                    <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 rounded-md bg-danger-subtle px-2 py-1.5 text-xs text-danger-text">
                      <span className="flex-1">Apagar este comentário?</span>
                      <Button type="button" size="sm" variant="destructive" className="h-7" onClick={() => onDelete(c.id).then(() => setConfirming(null))}>
                        Apagar
                      </Button>
                      <Button type="button" size="sm" variant="ghost" className="h-7 text-foreground" onClick={() => setConfirming(null)}>
                        Cancelar
                      </Button>
                    </div>
                  )}
                </div>
                {actions && (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Ações do comentário de ${c.author.name}`}
                        // Aparece com o mouse sobre o comentário ou em foco; sempre visível no toque (sem "passar o mouse")
                        className="absolute top-0 right-0 grid size-6 cursor-pointer place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted/30 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover/comment:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
                      >
                        <MoreHorizontal className="size-4" aria-hidden="true" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-36">
                      {c.mine && (
                        <DropdownMenuItem className="cursor-pointer gap-2 focus:bg-muted/30 focus:text-foreground" onSelect={() => setEditing({ id: c.id, body: c.body })}>
                          <Pencil aria-hidden="true" /> Editar
                        </DropdownMenuItem>
                      )}
                      {c.canDelete && (
                        <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onSelect={() => setConfirming(c.id)}>
                          <Trash2 aria-hidden="true" /> Apagar
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            );
          })}
        </div>
      )}
      <form
        className={cn(pad, empty ? "py-3" : "border-t border-border py-3", fill && empty && "mt-auto")}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {/* Campo com o envio dentro (como Figma e Notion): o botão só ganha cor quando há o que enviar. */}
        <div className="relative rounded-md border border-input bg-background transition-[box-shadow,border-color] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
          <Textarea
            aria-label={empty ? "Escrever comentário" : "Responder"}
            placeholder={empty ? "Escreva um comentário…" : "Responder…"}
            value={draft}
            maxLength={COMMENT_MAX}
            rows={1}
            autoFocus={autoFocus}
            // Sem borda própria (a moldura é a do contêiner); cresce só para baixo, até ~5 linhas, depois rola
            className="max-h-32 min-h-10 min-w-0 resize-none border-0 py-2.5 pr-11 shadow-none [overflow-wrap:anywhere] focus-visible:ring-0"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button
            type="submit"
            aria-label="Enviar"
            title="Enviar (Enter)"
            disabled={!canSend}
            className={cn(
              "absolute right-1.5 bottom-1.5 grid size-7 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              canSend ? "cursor-pointer bg-secondary text-secondary-foreground hover:bg-secondary/90" : "bg-muted/40 text-muted-foreground"
            )}
          >
            <ArrowUp className="size-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        {empty && <p className="mt-2 text-xs text-muted-foreground">Só a equipe da Mídia e o Admin veem.</p>}
      </form>
    </div>
  );
}
