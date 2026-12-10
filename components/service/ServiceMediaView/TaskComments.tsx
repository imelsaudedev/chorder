"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { MediaCommentView } from "@/lib/media-comments";
import { useConversationsPanel } from "@/components/service/conversations/ConversationsProvider";
import ResolveButton from "@/components/service/conversations/ResolveButton";
import { Check, MessageCircle, MessageCirclePlus, PanelRight } from "lucide-react";
import { useEffect, useState } from "react";
import CommentThread from "./CommentThread";

type Props = {
  taskId: string;
  /** Cor do balão: preto (normal), azul (resposta nova para quem participa), vazado com ✓ (resolvida). */
  state?: "normal" | "new" | "resolved";
  resolved?: { byName: string } | null;
  /** A conversa foi aberta (marca como lida). */
  onOpened?: () => void;
  onResolve?: () => void;
  onReopen?: () => void;
  /** O que a tarefa diz (texto ou arquivo), para o título e os rótulos. */
  label: string;
  fnName: string;
  color: string;
  comments: MediaCommentView[];
  onSend: (body: string) => Promise<boolean>;
  onEdit: (id: number, body: string) => Promise<boolean>;
  onDelete: (id: number) => Promise<boolean>;
};

/**
 * Comentários de uma tarefa da aba Mídia. Com comentários, um marcador (balão com o número) sempre visível; sem,
 * um balão que aparece ao passar o mouse na tarefa (sempre visível em tela de toque, onde não há "passar o mouse").
 * A conversa abre num balão preso à tarefa a partir de 640px, e numa gaveta de baixo no celular.
 */
export default function TaskComments({
  taskId,
  state = "normal",
  resolved = null,
  onOpened,
  onResolve,
  onReopen,
  label,
  fnName,
  color,
  comments,
  ...actions
}: Props) {
  const [open, setOpenState] = useState(false);
  const wide = useMediaQuery("(min-width: 640px)");
  const desktop = useMediaQuery("(min-width: 1024px)");
  const panel = useConversationsPanel();
  const count = comments.length;
  const title = `${fnName} · ${label}`;

  function setOpen(next: boolean) {
    // O balão sempre abre o balão. Se a central estava numa conversa, ela volta para a lista: a mesma conversa não
    // fica em dois lugares ao mesmo tempo.
    setOpenState(next);
    if (next) {
      onOpened?.();
      if (panel.openRef) panel.setOpenRef(null);
    }
  }

  // Atalho do balão para a central (só no computador, onde ela fica ao lado; no celular as duas são gavetas).
  const toPanel = panel.enabled && desktop && count > 0 && (
    <button
      type="button"
      aria-label="Abrir na central de conversas"
      title="Abrir na central"
      onClick={() => {
        setOpenState(false);
        panel.openInPanel(taskId);
      }}
      className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <PanelRight className="size-4" aria-hidden="true" />
    </button>
  );

  // Mensagem nova chegando com a conversa aberta também conta como lida.
  useEffect(() => {
    if (open && state === "new") onOpened?.();
  }, [open, state, onOpened]);

  const resolveButton = count > 0 && onResolve && onReopen && (
    <ResolveButton resolved={resolved} onResolve={onResolve} onReopen={onReopen} />
  );

  const trigger =
    count > 0 ? (
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={`${count} ${count === 1 ? "comentário" : "comentários"} em ${label}${state === "new" ? ", com resposta nova" : state === "resolved" ? ", resolvida" : ""}. Abrir a conversa`}
        // 20px, como a linha do texto da tarefa; preta no tema claro (cor do texto do tema: clara no escuro);
        // alvo de toque de 32px numa área invisível em volta
        className={`relative inline-flex h-5 shrink-0 cursor-pointer items-center gap-0.5 rounded-full px-1.5 text-[11px] font-semibold leading-none transition-colors before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-[''] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
          state === "new"
            ? "bg-secondary text-secondary-foreground"
            : state === "resolved"
              ? "bg-transparent text-muted-foreground ring-[1.5px] ring-border-strong ring-inset"
              : "bg-foreground text-background"
        }`}
      >
        {state === "resolved" ? <Check className="size-3" aria-hidden="true" /> : <MessageCircle className="size-3" aria-hidden="true" />}
        {count}
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={`Comentar ${label}`}
        title="Comentar"
        // 24px (alvo de toque de 32px em volta); aparece com o hover da tarefa, sempre visível no toque
        className="relative -my-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity before:absolute before:-inset-1 before:content-[''] hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover/task:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <MessageCirclePlus className="size-3.5" aria-hidden="true" />
      </button>
    );

  const thread = <CommentThread comments={comments} {...actions} />;

  if (!wide) {
    return (
      <>
        {trigger}
        {open && (
          <ResponsiveModal open onOpenChange={setOpen} title={title}>
            {resolveButton && <div className="-mt-2 flex px-4 pb-2">{resolveButton}</div>}
            {thread}
          </ResponsiveModal>
        )}
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0" aria-label={`Conversa sobre ${label}`}>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</span>
          {resolveButton}
          {toPanel}
        </div>
        {thread}
      </PopoverContent>
    </Popover>
  );
}
