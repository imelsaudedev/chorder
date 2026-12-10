"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, formatCommentTime, type MediaCommentView } from "@/lib/media-comments";
import { useEffect, useRef, useState } from "react";

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

/**
 * A conversa de uma tarefa: os comentários (foto, nome, hora, texto) e o campo para responder. Quem escreveu edita
 * e apaga o próprio comentário; o Admin também apaga. Apagar pede confirmação na própria linha. Enter envia,
 * Shift+Enter quebra a linha.
 */
export default function CommentThread({
  comments,
  onSend,
  onEdit,
  onDelete,
  fill = false,
}: {
  comments: MediaCommentView[];
  /** Ocupa a altura que houver (painel da central) em vez de limitar a lista a ~288px (balão). */
  fill?: boolean;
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

  return (
    <div className={`flex min-h-0 flex-col ${fill ? "flex-1" : ""}`}>
      <div ref={listRef} className={`flex min-h-0 min-w-0 flex-col overflow-y-auto overflow-x-hidden ${pad} ${fill ? "flex-1 gap-4 py-4" : "max-h-72 gap-3 py-3"}`}>
        {comments.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum comentário ainda. Só a equipe da Mídia e o Admin veem.</p>
        )}
        {comments.map((c) => (
          <div key={c.id} className="flex gap-2">
            <Avatar className="size-7 shrink-0">
              {c.author.image && <AvatarImage src={c.author.image} alt="" />}
              <AvatarFallback className="bg-secondary/15 text-[10px] font-medium text-secondary">{initialsOf(c.author.name)}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex flex-wrap items-baseline gap-x-1.5 text-xs">
                <span className="text-sm font-semibold">{c.author.name}</span>
                <span className="text-muted-foreground">
                  {formatCommentTime(c.createdAt)}
                  {c.editedAt && " · editado"}
                </span>
              </div>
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
                  />
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" onClick={saveEdit} disabled={!editing.body.trim()}>
                      Salvar
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                // `overflow-wrap: anywhere` (e não só break-words): um link ou palavra longa quebra e não alarga a gaveta
                <p className="whitespace-pre-wrap text-sm leading-5 [overflow-wrap:anywhere]">{c.body}</p>
              )}
              {confirming === c.id ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                  <span>Apagar este comentário?</span>
                  <Button type="button" size="sm" variant="destructive" className="h-7" onClick={() => onDelete(c.id).then(() => setConfirming(null))}>
                    Apagar
                  </Button>
                  <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setConfirming(null)}>
                    Cancelar
                  </Button>
                </div>
              ) : (
                editing?.id !== c.id &&
                (c.mine || c.canDelete) && (
                  <div className="flex gap-3 text-xs text-muted-foreground">
                    {c.mine && (
                      <button type="button" className="cursor-pointer hover:text-foreground" onClick={() => setEditing({ id: c.id, body: c.body })}>
                        Editar
                      </button>
                    )}
                    {c.canDelete && (
                      <button type="button" className="cursor-pointer hover:text-destructive" onClick={() => setConfirming(c.id)}>
                        Apagar
                      </button>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        ))}
      </div>
      <form
        className={`flex items-end gap-2 border-t border-border py-3 ${pad}`}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Textarea
          aria-label="Responder"
          placeholder={comments.length ? "Responder…" : "Escreva um comentário…"}
          value={draft}
          maxLength={COMMENT_MAX}
          rows={1}
          // min-w-0 + quebra em qualquer ponto: o campo cresce só para baixo (até ~160px, depois rola), nunca para os lados
          className="max-h-40 min-h-10 min-w-0 flex-1 [overflow-wrap:anywhere]"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button type="submit" className="h-10" disabled={!draft.trim() || busy}>
          Enviar
        </Button>
      </form>
    </div>
  );
}
