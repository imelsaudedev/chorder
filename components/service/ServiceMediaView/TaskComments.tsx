"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { MediaCommentView } from "@/lib/media-comments";
import { MessageCircle, MessageCirclePlus } from "lucide-react";
import { useState } from "react";
import CommentThread from "./CommentThread";

type Props = {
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
export default function TaskComments({ label, fnName, color, comments, ...actions }: Props) {
  const [open, setOpen] = useState(false);
  const wide = useMediaQuery("(min-width: 640px)");
  const count = comments.length;
  const title = `${fnName} · ${label}`;

  const trigger =
    count > 0 ? (
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={`${count} ${count === 1 ? "comentário" : "comentários"} em ${label}. Abrir a conversa`}
        // 20px, como a linha do texto da tarefa; preta no tema claro (cor do texto do tema: clara no escuro);
        // alvo de toque de 32px numa área invisível em volta
        className="relative inline-flex h-5 shrink-0 cursor-pointer items-center gap-0.5 rounded-full bg-foreground px-1.5 text-[11px] font-semibold leading-none text-background before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-[''] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <MessageCircle className="size-3" aria-hidden="true" />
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
        </div>
        {thread}
      </PopoverContent>
    </Popover>
  );
}
