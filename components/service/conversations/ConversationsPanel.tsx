"use client";

import CommentThread from "@/components/service/ServiceMediaView/CommentThread";
import { useMediaComments } from "@/components/service/ServiceMediaView/useMediaComments";
import { useServiceMedia } from "@/components/service/ServiceMediaView/useServiceMedia";
import { useUnitTypes } from "@/components/service/ServicePlanEditor/UnitTypesProvider";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { SEGMENT_ITEM, SEGMENT_ON, SEGMENT_TRACK } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { conversationKey, MEDIA_TASK, SONG_BLOCK, type ConversationKind } from "@/lib/conversation-kinds";
import type { ConversationSummary } from "@/lib/conversations";
import { formatCommentTime } from "@/lib/media-comments";
import { cn } from "@/lib/utils";
import type { ClientService } from "@/prisma/models";
import { ArrowLeft, Check, CheckCheck, Crosshair, MessagesSquare, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { conversationTargets, FALLBACK_TITLE, songBlockTargets, type ConversationTarget } from "./conversationTargets";
import { useConversationsPanel, type ConversationId } from "./ConversationsProvider";
import ResolveButton from "./ResolveButton";
import { useConversations } from "./useConversations";

type Filter = "you" | "open" | "resolved";
type Conv = ReturnType<typeof useConversations>;

const keyOf = (c: ConversationId) => conversationKey(c.kind, c.ref);
const titleOf = (c: ConversationId, target: ConversationTarget | undefined) => target?.title || FALLBACK_TITLE[c.kind] || "Conversa";

const NO_COLOR = "#6b7280";
/** Botão de ícone do cabeçalho do painel: 36px, realce neutro como as ações do cabeçalho da liturgia. */
const ICON_BUTTON = "size-9 text-muted-foreground hover:bg-muted/30 hover:text-foreground";

/**
 * Central de conversas da liturgia. A partir de 1024px fica ao lado da página e a empurra (o `ClientPage` abre a
 * coluna), sem bloquear: dá para rolar e editar as tarefas com ela aberta. Abaixo disso é uma gaveta (à direita
 * no tablet, de baixo no celular) com o mesmo conteúdo e o mesmo cabeçalho.
 */
export default function ConversationsPanel({ service }: { service: ClientService | null | undefined }) {
  const ctx = useConversationsPanel();
  const wide = useMediaQuery("(min-width: 1024px)");
  const tablet = useMediaQuery("(min-width: 640px)");
  if (!ctx.enabled) return null;
  if (wide) {
    if (!ctx.panelOpen) return null;
    return (
      <aside
        aria-label="Conversas"
        className="stage-mode-hidden sticky top-0 flex h-dvh min-h-0 flex-col border-l border-border bg-background"
        onKeyDown={(e) => {
          // Esc volta da conversa para a lista e, na lista, fecha (com algo escrito no campo, o Esc fica com ele).
          if (e.key !== "Escape" || e.defaultPrevented) return;
          const t = e.target;
          if (t instanceof HTMLTextAreaElement && t.value) return;
          e.preventDefault();
          if (ctx.open) ctx.setOpen(null);
          else ctx.setPanelOpen(false);
        }}
      >
        <ConversationsContent service={service} wide />
      </aside>
    );
  }
  return (
    <Drawer open={ctx.panelOpen} onOpenChange={ctx.setPanelOpen} direction={tablet ? "right" : "bottom"} shouldScaleBackground={false}>
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:h-[85dvh] data-[vaul-drawer-direction=right]:sm:max-w-sm">
        <DrawerTitle className="sr-only">Conversas</DrawerTitle>
        <ConversationsContent service={service} wide={false} />
      </DrawerContent>
    </Drawer>
  );
}

function ConversationsContent({ service, wide }: { service: ClientService | null | undefined; wide: boolean }) {
  const ctx = useConversationsPanel();
  const conv = useConversations(ctx.slug, true);
  const usesMedia = ctx.kinds.includes(MEDIA_TASK);
  const media = useServiceMedia(ctx.slug, usesMedia);
  const unitTypes = useUnitTypes();
  const tBlock = useTranslations("UnitTypes");
  // De que trata cada conversa, por tipo: tarefas da Mídia e blocos das cifras.
  const targets = useMemo(() => {
    const out = new Map<string, ConversationTarget>();
    if (usesMedia && media.data) {
      for (const [k, v] of conversationTargets(service?.plan, media.data, media.functions, unitTypes.label)) out.set(k, v);
    }
    if (ctx.kinds.includes(SONG_BLOCK)) {
      for (const [k, v] of songBlockTargets(service, (type) => tBlock(type as Parameters<typeof tBlock>[0]))) out.set(k, v);
    }
    return out;
  }, [usesMedia, media.data, media.functions, service, unitTypes.label, ctx.kinds, tBlock]);
  // Ao voltar da conversa, o foco volta para a linha dela; o filtro escolhido também se mantém.
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter | null>(null);

  if (ctx.open) {
    const id = ctx.open;
    return (
      <ThreadView
        key={keyOf(id)}
        id={id}
        target={targets.get(keyOf(id))}
        conv={conv}
        wide={wide}
        onBack={() => {
          setLastKey(keyOf(id));
          ctx.setOpen(null);
        }}
      />
    );
  }
  return <ListView conv={conv} targets={targets} wide={wide} focusKey={lastKey} filter={filter} onFilter={setFilter} />;
}

/** Linha de cima do painel: mesma altura (36px) e mesma distância do topo da linha de ações da página. */
function PanelTop({ wide, children }: { wide: boolean; children: React.ReactNode }) {
  const ctx = useConversationsPanel();
  return (
    <div className={cn("flex h-9 shrink-0 items-center gap-1 pr-2 pl-4", wide ? "mt-4 sm:mt-5" : "mt-3")}>
      {children}
      <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} aria-label="Fechar conversas" title="Fechar" onClick={() => ctx.setPanelOpen(false)}>
        <X />
      </Button>
    </div>
  );
}

function FunctionDot({ target, className }: { target: ConversationTarget | undefined; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full", target?.dotClassName, className)}
      style={target?.dotClassName ? undefined : { backgroundColor: target?.color || NO_COLOR }}
    />
  );
}

function ListView({
  conv,
  targets,
  wide,
  focusKey,
  filter: chosen,
  onFilter,
}: {
  conv: Conv;
  targets: Map<string, ConversationTarget>;
  wide: boolean;
  focusKey: string | null;
  filter: Filter | null;
  onFilter: (f: Filter) => void;
}) {
  const ctx = useConversationsPanel();
  const listRef = useRef<HTMLUListElement>(null);
  const mine = conv.conversations.filter((c) => c.participating);
  // Sem conversas suas, começa em Abertas (a aba vazia não serve de entrada).
  const filter: Filter = chosen ?? (mine.length > 0 || conv.loading ? "you" : "open");
  const order = (c: ConversationSummary) => targets.get(keyOf(c))?.order ?? Number.MAX_SAFE_INTEGER;
  const open = conv.conversations.filter((c) => !c.resolved);
  const resolved = conv.conversations.filter((c) => !!c.resolved);

  // Para você: da mais recente para a mais antiga (já vem assim). Abertas e Resolvidas: na ordem do culto.
  const list = filter === "you" ? mine : (filter === "resolved" ? resolved : open).sort((a, b) => order(a) - order(b));
  const anyUnread = conv.conversations.some((c) => c.unread > 0);

  // Sair da lista apaga o destaque.
  const { highlight } = ctx;
  useEffect(() => () => highlight(null), [highlight]);

  // Voltando de uma conversa, o foco fica na linha dela (quem navega por teclado não recomeça do topo).
  useEffect(() => {
    if (focusKey) listRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: false });
  }, [focusKey]);

  function openConversation(id: ConversationId) {
    highlight(null);
    ctx.setOpen({ kind: id.kind, ref: id.ref });
    // No painel ao lado, a página já vai até a tarefa; na gaveta, isso fica no "Ver na liturgia".
    if (wide) ctx.goTo(id);
  }

  const segment = (value: Filter, label: string, count?: number) => (
    <button
      key={value}
      type="button"
      role="radio"
      aria-checked={filter === value}
      onClick={() => onFilter(value)}
      className={cn(
        SEGMENT_ITEM,
        "inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 px-2 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        filter === value ? SEGMENT_ON : "text-muted-foreground"
      )}
    >
      {label}
      {!!count && (
        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[11px] leading-none font-semibold text-secondary-foreground">
          {count}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelTop wide={wide}>
        <h2 className="flex-1 font-display text-base font-semibold text-primary">Conversas</h2>
        {anyUnread && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={ICON_BUTTON}
            aria-label="Marcar tudo como lido"
            title="Marcar tudo como lido"
            onClick={conv.markAllRead}
          >
            <CheckCheck />
          </Button>
        )}
      </PanelTop>

      <div role="radiogroup" aria-label="Mostrar" className={cn(SEGMENT_TRACK, "mx-4 mt-3 flex shrink-0")}>
        {segment("you", "Para você", conv.forYouUnread)}
        {segment("open", "Abertas")}
        {segment("resolved", "Resolvidas")}
      </div>

      <ul ref={listRef} className="mt-3 min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain border-t border-border">
        {conv.loading ? (
          [0, 1, 2].map((i) => (
            <li key={i} aria-hidden="true" className="flex flex-col gap-2 px-4 py-3">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-3/5" />
            </li>
          ))
        ) : list.length === 0 ? (
          <li>
            <EmptyState filter={filter} kinds={ctx.kinds} />
          </li>
        ) : (
          list.map((c) => (
            <li key={keyOf(c)}>
              <ConversationRow
                c={c}
                target={targets.get(keyOf(c))}
                onOpen={() => openConversation(c)}
                onHover={wide ? (on) => highlight(on ? c : null) : undefined}
              />
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

/**
 * Uma conversa na lista. A tarefa é o título (é o que a pessoa reconhece); embaixo, de onde ela é (função e item
 * do culto) e a última mensagem. Não lidas: título em negrito e o número delas à direita, azul nas conversas de
 * que a pessoa participa e cinza nas dos outros.
 */
function ConversationRow({
  c,
  target,
  onOpen,
  onHover,
}: {
  c: ConversationSummary;
  target: ConversationTarget | undefined;
  onOpen: () => void;
  onHover?: (on: boolean) => void;
}) {
  const unread = c.unread > 0;
  const label = [
    target ? `${target.subtitle}: ${target.title}` : titleOf(c, target),
    unread ? `${c.unread} ${c.unread === 1 ? "não lida" : "não lidas"}` : null,
    c.resolved ? "resolvida" : null,
    `última de ${c.last.authorName}: ${c.last.body}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      data-key={keyOf(c)}
      aria-label={label}
      onClick={onOpen}
      onMouseEnter={onHover && (() => onHover(true))}
      onMouseLeave={onHover && (() => onHover(false))}
      onFocus={onHover && (() => onHover(true))}
      onBlur={onHover && (() => onHover(false))}
      className="flex w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left outline-none transition-colors duration-(--motion-swap) hover:bg-surface-subtle focus-visible:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <span className="flex items-start gap-3">
        <span
          className={cn(
            "line-clamp-2 min-w-0 flex-1 text-sm leading-5",
            unread ? "font-semibold text-foreground" : "font-medium",
            c.resolved && !unread && "text-muted-foreground"
          )}
        >
          {titleOf(c, target)}
        </span>
        <span className={cn("shrink-0 text-xs leading-5", unread && c.participating ? "font-medium text-secondary" : "text-muted-foreground")}>
          {formatCommentTime(c.lastAt)}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground">
        <FunctionDot target={target} />
        <span className="truncate">{target?.subtitle ?? ""}</span>
        {c.resolved && (
          <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-medium text-success-text">
            <Check className="size-3" aria-hidden="true" /> Resolvida
          </span>
        )}
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <span className={cn("min-w-0 flex-1 truncate text-sm leading-5", unread ? "text-foreground" : "text-muted-foreground")}>
          <span className="font-medium">{c.last.authorName}:</span> {c.last.body}
        </span>
        {unread && (
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-semibold",
              c.participating ? "bg-secondary text-secondary-foreground" : "bg-muted/50 text-foreground"
            )}
          >
            {c.unread}
          </span>
        )}
      </span>
    </button>
  );
}

/** Onde se começa uma conversa, conforme os tipos que a pessoa usa. */
function whereToComment(kinds: readonly ConversationKind[]): string {
  const places = [
    kinds.includes(MEDIA_TASK) && "ao lado de uma tarefa na aba Mídia",
    kinds.includes(SONG_BLOCK) && "no cabeçalho de um bloco na aba Cifras",
  ].filter(Boolean);
  return `Para comentar, toque no balão ${places.join(" ou ")}.`;
}

function EmptyState({ filter, kinds }: { filter: Filter; kinds: readonly ConversationKind[] }) {
  const [title, hint] = {
    you: ["Nada para você por enquanto", "As conversas em que você comentar aparecem aqui, com as respostas novas."],
    open: ["Nenhuma conversa aberta", whereToComment(kinds)],
    resolved: ["Nenhuma conversa resolvida", "Ao resolver uma conversa, ela sai de Abertas e vem para cá."],
  }[filter];
  return (
    <div className="flex flex-col items-center gap-1 px-8 py-12 text-center">
      <span className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted/30 text-muted-foreground">
        <MessagesSquare className="size-5" aria-hidden="true" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}

function ThreadView({
  id,
  target,
  conv,
  wide,
  onBack,
}: {
  id: ConversationId;
  target: ConversationTarget | undefined;
  conv: Conv;
  wide: boolean;
  onBack: () => void;
}) {
  const { kind, ref } = id;
  const ctx = useConversationsPanel();
  const comments = useMediaComments(ctx.slug, true, kind);
  const summary = conv.get(kind, ref);
  const list = comments.comments.filter((c) => c.taskId === ref);
  const backRef = useRef<HTMLButtonElement>(null);

  // Ao abrir, o foco vai para o "voltar" (quem usa teclado sabe onde está e sai com Enter ou Esc).
  useEffect(() => {
    if (wide) backRef.current?.focus({ preventScroll: true });
  }, [wide]);

  // No painel ao lado, aquilo de que a conversa aberta trata fica marcado na página (liga o que se lê ao que se vê).
  const { highlight } = ctx;
  useEffect(() => {
    if (!wide) return;
    highlight({ kind, ref });
    return () => highlight(null);
  }, [wide, kind, ref, highlight]);

  // Aberta = lida, inclusive o que chegar enquanto ela estiver na tela.
  const unread = summary?.unread ?? 0;
  const { markRead } = conv;
  useEffect(() => {
    if (unread > 0) markRead(kind, [ref]);
  }, [kind, ref, unread, markRead]);

  const resolved = summary?.resolved ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelTop wide={wide}>
        <div className="flex-1">
          <button
            ref={backRef}
            type="button"
            onClick={onBack}
            className="-mx-1 inline-flex h-9 cursor-pointer items-center gap-1 rounded-md px-1 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ArrowLeft size={14} strokeWidth={2.5} aria-hidden="true" />
            Conversas
          </button>
        </div>
      </PanelTop>

      <div className="shrink-0 border-b border-border px-4 pt-3 pb-4">
        <h2 className="line-clamp-3 font-display text-base leading-6 font-semibold text-primary">{titleOf(id, target)}</h2>
        <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
          <FunctionDot target={target} />
          <span className="truncate">{target?.subtitle ?? ""}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {list.length > 0 && (
            <ResolveButton className="h-8 px-2.5 text-sm" resolved={resolved} onResolve={() => conv.resolve(kind, ref)} onReopen={() => conv.reopen(kind, ref)} />
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:bg-muted/30 hover:text-foreground"
            onClick={() => {
              if (!wide) ctx.setPanelOpen(false);
              ctx.goTo(id);
            }}
          >
            <Crosshair /> Ver na liturgia
          </Button>
        </div>
        {resolved && (
          <p className="mt-2 text-xs text-muted-foreground">
            Resolvida por {resolved.byName}, {formatCommentTime(resolved.at)}. Comentar reabre.
          </p>
        )}
      </div>

      <CommentThread fill comments={list} onSend={(body) => comments.add(ref, body)} onEdit={comments.edit} onDelete={comments.remove} />
    </div>
  );
}
