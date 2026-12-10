"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { useConversationsPanel } from "@/components/service/conversations/ConversationsProvider";
import { MEDIA_TASK, type ConversationKind } from "@/lib/conversation-kinds";
import ResolveButton from "@/components/service/conversations/ResolveButton";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { formatCommentTime, type MediaCommentView } from "@/lib/media-comments";
import { cn } from "@/lib/utils";
import { Check, CircleCheck, MessageCircle, MessageCirclePlus, PanelRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import CommentThread from "./CommentThread";

type Props = {
  /** Referência da conversa (na Mídia, o id da tarefa). */
  taskId: string;
  /** Tipo da conversa (padrão: tarefa da Mídia). */
  kind?: ConversationKind;
  /** O elemento a que o balão se prende (a linha da tarefa, o bloco da cifra), procurado a partir do marcador. */
  anchorSelector?: string;
  /** Cor do balão: preto (normal), azul (resposta nova para quem participa), vazado com ✓ (resolvida). */
  state?: "normal" | "new" | "resolved";
  resolved?: { byName: string; at?: string } | null;
  /** A conversa foi aberta (marca como lida). */
  onOpened?: () => void;
  onResolve?: () => void;
  onReopen?: () => void;
  /** O que a tarefa diz (texto ou arquivo), para o título e os rótulos. */
  label: string;
  /** Título do cabeçalho do balão (na Mídia, a função). */
  fnName: string;
  /** Cor do ponto do cabeçalho (hex) ou, no lugar, uma classe (`dotClassName`). */
  color?: string;
  dotClassName?: string;
  /**
   * Cor do marcador com comentários no estado normal e do botão de comentar, no lugar do preto e do cinza das
   * tarefas da Mídia (no bloco da cifra: as cores do bloco). Novidade (azul) e resolvida não mudam.
   */
  tone?: { marker: string; add: string };
  comments: MediaCommentView[];
  onSend: (body: string) => Promise<boolean>;
  onEdit: (id: number, body: string) => Promise<boolean>;
  onDelete: (id: number) => Promise<boolean>;
};

/** Botão de ícone do cabeçalho do balão: 28px, realce neutro. */
const HEAD_ICON =
  "grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/**
 * Comentários de uma tarefa da aba Mídia. Com comentários, um marcador (balão com o número) sempre visível; sem,
 * um balão que aparece ao passar o mouse na tarefa (sempre visível em tela de toque, onde não há "passar o mouse").
 * A conversa abre num balão preso à linha da tarefa a partir de 640px (abre embaixo do texto inteiro, sem cobri-lo),
 * e numa gaveta de baixo no celular. No balão, a tarefa já está à vista: o cabeçalho traz só a função e as ações.
 */
export default function TaskComments({
  taskId,
  kind = MEDIA_TASK,
  anchorSelector = "[data-media-task]",
  dotClassName,
  tone,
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
  const triggerRef = useRef<HTMLButtonElement>(null);

  // O balão se prende à linha inteira da tarefa (não ao marcador), para abrir embaixo do texto todo. A linha é um
  // elemento de verdade: o posicionamento acompanha rolagem e mudança de tamanho.
  const [row, setRow] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setRow(triggerRef.current?.closest<HTMLElement>(anchorSelector) ?? null);
  }, [anchorSelector]);
  const anchorRef = useMemo(() => ({ current: row }), [row]);

  function setOpen(next: boolean) {
    // O balão sempre abre o balão. Se a central estava numa conversa, ela volta para a lista: a mesma conversa não
    // fica em dois lugares ao mesmo tempo.
    setOpenState(next);
    if (next) {
      onOpened?.();
      if (panel.open) panel.setOpen(null);
    }
  }

  // Mensagem nova chegando com a conversa aberta também conta como lida.
  useEffect(() => {
    if (open && state === "new") onOpened?.();
  }, [open, state, onOpened]);

  const canResolve = count > 0 && !!onResolve && !!onReopen;

  const trigger =
    count > 0 ? (
      <button
        ref={triggerRef}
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
              : (tone?.marker ?? "bg-foreground text-background")
        }`}
      >
        {state === "resolved" ? <Check className="size-3" aria-hidden="true" /> : <MessageCircle className="size-3" aria-hidden="true" />}
        {count}
      </button>
    ) : (
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={`Comentar ${label}`}
        title="Comentar"
        // 24px (alvo de toque de 32px em volta); aparece com o hover da tarefa, sempre visível no toque
        className={cn(
          "relative -my-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md opacity-0 transition-opacity before:absolute before:-inset-1 before:content-[''] hover:bg-background focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover/task:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
          tone?.add ?? "text-muted-foreground hover:text-foreground"
        )}
      >
        <MessageCirclePlus className="size-3.5" aria-hidden="true" />
      </button>
    );

  // Faixa de resolvida: diz quem resolveu e oferece reabrir ali mesmo (a cor da pílula sozinha é discreta demais).
  const resolvedBar = resolved && canResolve && (
    <div className="flex items-center gap-1.5 border-b border-success-border bg-success-subtle px-3 py-1.5 text-xs text-success-text">
      <Check className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">
        Resolvida por {resolved.byName}
        {resolved.at && `, ${formatCommentTime(resolved.at)}`}
      </span>
      <button type="button" onClick={onReopen} className="shrink-0 cursor-pointer font-medium underline underline-offset-2 hover:no-underline">
        Reabrir
      </button>
    </div>
  );

  const thread = <CommentThread comments={comments} {...actions} />;

  if (!wide) {
    return (
      <>
        {trigger}
        {open && (
          <ResponsiveModal open onOpenChange={setOpen} title={`${fnName} · ${label}`}>
            {canResolve && !resolved && (
              <div className="-mt-2 flex px-4 pb-2">
                <ResolveButton resolved={null} onResolve={onResolve!} onReopen={onReopen!} />
              </div>
            )}
            {resolvedBar}
            {thread}
          </ResponsiveModal>
        )}
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {row && <PopoverAnchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />}
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        collisionPadding={12}
        className="w-[22rem] overflow-hidden p-0"
        aria-label={`Conversa sobre ${label}`}
        // O foco vai para o campo de resposta (não para o primeiro ícone do cabeçalho): abrir é para ler e responder.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
        }}
      >
        <div className="flex h-11 items-center gap-1 border-b border-border pr-1.5 pl-3">
          <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dotClassName)} style={dotClassName ? undefined : { backgroundColor: color }} />
          <span className="ml-1 min-w-0 flex-1 truncate text-sm font-medium">{fnName}</span>
          {canResolve && (
            <button
              type="button"
              aria-pressed={!!resolved}
              aria-label={resolved ? "Reabrir a conversa" : "Resolver a conversa"}
              title={resolved ? "Resolvida. Tocar reabre" : "Resolver"}
              onClick={resolved ? onReopen : onResolve}
              className={cn(HEAD_ICON, resolved && "text-success-text hover:bg-success-subtle hover:text-success-text")}
            >
              {resolved ? (
                <CircleCheck className="size-[18px] fill-success-text text-background" aria-hidden="true" />
              ) : (
                <CircleCheck className="size-[18px]" aria-hidden="true" />
              )}
            </button>
          )}
          {/* Atalho para a central (só no computador, onde ela fica ao lado). */}
          {panel.enabled && desktop && count > 0 && (
            <button
              type="button"
              aria-label="Abrir na central de conversas"
              title="Abrir na central"
              onClick={() => {
                setOpenState(false);
                panel.openInPanel({ kind, ref: taskId });
              }}
              className={HEAD_ICON}
            >
              <PanelRight className="size-4" aria-hidden="true" />
            </button>
          )}
          <button type="button" aria-label="Fechar" title="Fechar" onClick={() => setOpen(false)} className={HEAD_ICON}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {resolvedBar}
        {thread}
      </PopoverContent>
    </Popover>
  );
}
