"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import CommentThread from "@/components/service/ServiceMediaView/CommentThread";
import { useMediaComments } from "@/components/service/ServiceMediaView/useMediaComments";
import { useServiceMedia } from "@/components/service/ServiceMediaView/useServiceMedia";
import { useUnitTypes } from "@/components/service/ServicePlanEditor/UnitTypesProvider";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { ConversationSummary } from "@/lib/conversations";
import { formatCommentTime } from "@/lib/media-comments";
import { cn } from "@/lib/utils";
import type { ClientService } from "@/prisma/models";
import { ChevronLeft, Crosshair, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { conversationTargets, type ConversationTarget } from "./conversationTargets";
import { useConversationsPanel } from "./ConversationsProvider";
import ResolveButton from "./ResolveButton";
import { useConversations } from "./useConversations";

type Filter = "you" | "open" | "resolved";

/**
 * Central de conversas da liturgia. A partir de 1024px fica ao lado da página e a empurra (o `ClientPage` abre a
 * coluna), sem bloquear: dá para rolar e editar as tarefas com ela aberta. Abaixo disso é uma gaveta
 * (`ResponsiveModal`: à direita no tablet, de baixo no celular).
 */
export default function ConversationsPanel({ service }: { service: ClientService | null | undefined }) {
  const ctx = useConversationsPanel();
  const wide = useMediaQuery("(min-width: 1024px)");
  if (!ctx.enabled) return null;
  if (wide) {
    if (!ctx.panelOpen) return null;
    return (
      <aside
        aria-label="Conversas"
        className="stage-mode-hidden sticky top-0 flex h-dvh min-h-0 flex-col border-l border-border bg-background"
      >
        <ConversationsContent service={service} wide />
      </aside>
    );
  }
  return (
    <ResponsiveModal open={ctx.panelOpen} onOpenChange={ctx.setPanelOpen} title="Conversas">
      <div className="flex h-[75dvh] min-h-0 flex-col sm:h-auto sm:flex-1">
        <ConversationsContent service={service} wide={false} />
      </div>
    </ResponsiveModal>
  );
}

function ConversationsContent({ service, wide }: { service: ClientService | null | undefined; wide: boolean }) {
  const ctx = useConversationsPanel();
  const conv = useConversations(ctx.slug, true);
  const media = useServiceMedia(ctx.slug, true);
  const unitTypes = useUnitTypes();
  const targets = useMemo(
    () => (media.data ? conversationTargets(service?.plan, media.data, media.functions, unitTypes.label) : new Map<string, ConversationTarget>()),
    [media.data, media.functions, service?.plan, unitTypes.label]
  );

  if (ctx.openRef) {
    return <ThreadView ref_={ctx.openRef} target={targets.get(ctx.openRef)} conv={conv} wide={wide} />;
  }
  return <ListView conv={conv} targets={targets} wide={wide} />;
}

function ListView({
  conv,
  targets,
  wide,
}: {
  conv: ReturnType<typeof useConversations>;
  targets: Map<string, ConversationTarget>;
  wide: boolean;
}) {
  const ctx = useConversationsPanel();
  const mine = conv.conversations.filter((c) => c.participating);
  const [chosen, setChosen] = useState<Filter | null>(null);
  const filter: Filter = chosen ?? (mine.length > 0 ? "you" : "open");
  const order = (c: ConversationSummary) => targets.get(c.ref)?.order ?? Number.MAX_SAFE_INTEGER;

  // Para você: da mais recente para a mais antiga (já vem assim). Abertas e Resolvidas: na ordem do culto.
  const list =
    filter === "you"
      ? mine
      : conv.conversations.filter((c) => (filter === "resolved" ? !!c.resolved : !c.resolved)).sort((a, b) => order(a) - order(b));
  const anyUnread = conv.conversations.some((c) => c.unread > 0);

  // Sair da lista apaga o destaque da tarefa.
  useEffect(() => () => ctx.highlightTask(null), [ctx]);

  function open(ref: string) {
    ctx.highlightTask(null);
    ctx.setOpenRef(ref);
    // No painel ao lado, a tela já vai até a tarefa; na gaveta, isso fica no "Ver na liturgia".
    if (wide) ctx.goToTask(ref);
  }

  const tab = (value: Filter, label: string, count?: number) => (
    <button
      type="button"
      aria-pressed={filter === value}
      onClick={() => setChosen(value)}
      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
    >
      {label}
      {!!count && (
        <span className="min-w-4 rounded-full bg-secondary px-1 text-[10px] leading-4 font-semibold text-secondary-foreground">{count}</span>
      )}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        {wide && <h2 className="flex-1 font-display text-base font-semibold text-primary">Conversas</h2>}
        <button
          type="button"
          disabled={!anyUnread}
          onClick={() => conv.markRead(conv.conversations.map((c) => c.ref))}
          className={cn(
            "cursor-pointer text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:cursor-default disabled:no-underline disabled:opacity-50",
            !wide && "ml-auto"
          )}
        >
          Marcar tudo como lido
        </button>
        {wide && (
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Fechar conversas" onClick={() => ctx.setPanelOpen(false)}>
            <X />
          </Button>
        )}
      </div>
      <div role="group" aria-label="Filtro" className="mx-4 mb-2 flex gap-0.5 rounded-lg bg-muted/40 p-0.5">
        {tab("you", "Para você", conv.forYouUnread)}
        {tab("open", "Abertas")}
        {tab("resolved", "Resolvidas")}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto border-t border-border">
        {list.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">
            {filter === "you" ? "Você ainda não comentou nesta liturgia." : filter === "resolved" ? "Nenhuma conversa resolvida." : "Nenhuma conversa aberta."}
          </li>
        )}
        {list.map((c) => {
          const t = targets.get(c.ref);
          // Na aba "Para você" o ponto é só do que é seu; nas outras, qualquer novidade.
          const unread = c.unread > 0 && (c.participating || filter !== "you");
          return (
            <li key={c.ref} className="border-b border-border/60">
              <button
                type="button"
                onClick={() => open(c.ref)}
                onMouseEnter={wide ? () => ctx.highlightTask(c.ref) : undefined}
                onMouseLeave={wide ? () => ctx.highlightTask(null) : undefined}
                className="grid w-full cursor-pointer grid-cols-[0.75rem_minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 px-3 py-2.5 text-left hover:bg-surface-subtle"
              >
                <span className="pt-1.5">
                  {unread && (
                    <span
                      aria-label="Não lida"
                      className={cn("block size-2 rounded-full", c.participating ? "bg-secondary" : "bg-muted-foreground")}
                    />
                  )}
                </span>
                <span className={cn("flex min-w-0 items-center gap-1.5 text-sm", unread ? "font-semibold" : "font-medium")}>
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: t?.color ?? "#6b7280" }} />
                  <span className="truncate">{t ? `${t.fnName} · ${t.taskText}` : "Tarefa"}</span>
                </span>
                <span className="text-xs whitespace-nowrap text-muted-foreground">{formatCommentTime(c.lastAt)}</span>
                <span className="col-start-2 col-end-4 truncate text-xs text-muted-foreground">
                  {t?.where}
                  {c.resolved && <span className="text-success-text">{t?.where ? " · " : ""}✓ resolvida por {c.resolved.byName}</span>}
                </span>
                <span className={cn("col-start-2 col-end-4 flex gap-1.5 text-sm", unread ? "text-foreground" : "text-muted-foreground")}>
                  <span className="min-w-0 flex-1 truncate">
                    {c.last.authorName}: {c.last.body}
                  </span>
                  {c.unread > 1 && <span className="text-xs text-muted-foreground">+{c.unread - 1}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ThreadView({
  ref_: ref,
  target,
  conv,
  wide,
}: {
  ref_: string;
  target: ConversationTarget | undefined;
  conv: ReturnType<typeof useConversations>;
  wide: boolean;
}) {
  const ctx = useConversationsPanel();
  const comments = useMediaComments(ctx.slug, true);
  const summary = conv.byRef.get(ref);
  const list = comments.comments.filter((c) => c.taskId === ref);

  // Aberta = lida, inclusive o que chegar enquanto ela estiver na tela.
  const unread = summary?.unread ?? 0;
  const { markRead } = conv;
  useEffect(() => {
    if (unread > 0) markRead([ref]);
  }, [ref, unread, markRead]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 px-2 pt-2">
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => ctx.setOpenRef(null)}>
          <ChevronLeft /> Conversas
        </Button>
        {wide && (
          <Button type="button" variant="ghost" size="icon" className="ml-auto size-8" aria-label="Fechar conversas" onClick={() => ctx.setPanelOpen(false)}>
            <X />
          </Button>
        )}
      </div>
      <div className="flex items-start gap-2 border-b border-border px-4 pt-1 pb-3">
        <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: target?.color ?? "#6b7280" }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{target ? `${target.fnName} · ${target.taskText}` : "Tarefa"}</p>
          {target?.where && <p className="truncate text-xs text-muted-foreground">{target.where}</p>}
        </div>
        {list.length > 0 && (
          <ResolveButton resolved={summary?.resolved ?? null} onResolve={() => conv.resolve(ref)} onReopen={() => conv.reopen(ref)} />
        )}
      </div>
      {!wide && (
        <div className="flex justify-center px-4 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              ctx.setPanelOpen(false);
              ctx.goToTask(ref);
            }}
          >
            <Crosshair /> Ver na liturgia
          </Button>
        </div>
      )}
      <CommentThread
        fill
        comments={list}
        onSend={(body) => comments.add(ref, body)}
        onEdit={comments.edit}
        onDelete={comments.remove}
      />
    </div>
  );
}
