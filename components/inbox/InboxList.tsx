"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { conversationKey, MEDIA_TASK, SONG_BLOCK } from "@/lib/conversation-kinds";
import type { InboxConversation } from "@/lib/inbox-server";
import { formatCommentTime } from "@/lib/media-comments";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { unitColorClasses } from "@/components/song/unit-colors";
import { Bell, Check, MessagesSquare, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useInbox } from "./useInbox";

/** Abre a liturgia já na conversa (a central de conversas da liturgia lê `?conversa=`). */
export const conversationHref = (c: Pick<InboxConversation, "kind" | "ref" | "service">) =>
  `/services/${c.service.slug}?conversa=${encodeURIComponent(conversationKey(c.kind, c.ref))}`;

const two = (n: number) => String(n).padStart(2, "0");
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}`;
};

/**
 * Lista da central única: as conversas de que a pessoa participa (com resposta nova primeiro) e, separadas, as
 * notificações do Admin. Tocar numa conversa abre a liturgia já nela (e ler lá marca como lida).
 */
export default function InboxList() {
  const inbox = useInbox();
  const tBlock = useTranslations("UnitTypes");
  const adminItems = inbox.admin?.items ?? [];

  if (inbox.loading) {
    return (
      <div className="flex flex-col gap-4" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        ))}
      </div>
    );
  }

  if (inbox.conversations.length === 0 && adminItems.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 px-8 py-12 text-center">
        <span className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted/30 text-muted-foreground">
          <Bell className="size-5" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium">Nada por aqui</p>
        <p className="text-sm text-muted-foreground">
          As conversas em que você comentar, em qualquer liturgia, aparecem aqui com as respostas novas.
        </p>
      </div>
    );
  }

  const title = (c: InboxConversation) => {
    const t = c.target;
    if (t?.kind === SONG_BLOCK) {
      const name = `${tBlock(t.blockType)} ${t.blockNumber}`;
      return t.firstLine ? `${name}: ${t.firstLine}` : name;
    }
    if (t?.kind === MEDIA_TASK) return t.taskText || "Tarefa";
    return c.kind === SONG_BLOCK ? "Bloco da cifra" : "Tarefa";
  };
  const detail = (c: InboxConversation) => {
    const where = c.target?.kind === SONG_BLOCK ? `Cifras · ${c.target.songTitle}` : c.target?.kind === MEDIA_TASK ? `Mídia · ${c.target.functionName}` : "";
    const service = c.service.title || "Liturgia";
    return [`${service} (${shortDate(c.service.date)})`, where].filter(Boolean).join(" · ");
  };

  return (
    <div className="flex flex-col gap-8">
      {inbox.conversations.length > 0 && (
        <section aria-labelledby="inbox-conversas">
          <SectionTitle id="inbox-conversas" icon={<MessagesSquare className="size-4" aria-hidden="true" />}>
            Conversas
          </SectionTitle>
          <ul className="divide-y divide-border border-y border-border">
            {inbox.conversations.map((c) => (
              <li key={`${c.service.slug}|${conversationKey(c.kind, c.ref)}`}>
                <ConversationRow c={c} title={title(c)} detail={detail(c)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {adminItems.length > 0 && (
        <section aria-labelledby="inbox-admin">
          <SectionTitle id="inbox-admin" icon={<UserPlus className="size-4" aria-hidden="true" />}>
            Administração
          </SectionTitle>
          <ul className="divide-y divide-border border-y border-border">
            {adminItems.map((n) => (
              <li key={n.id}>
                <AdminRow n={n} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SectionTitle({ id, icon, children }: { id: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {icon}
      {children}
    </h2>
  );
}

const ROW = "flex w-full flex-col gap-1 py-3 outline-none transition-colors hover:bg-surface-subtle focus-visible:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-3";

function ConversationRow({ c, title, detail }: { c: InboxConversation; title: string; detail: string }) {
  const unread = c.unread > 0;
  const dot =
    c.target?.kind === SONG_BLOCK ? (
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", unitColorClasses[c.target.blockType].circleBackground)} />
    ) : (
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: c.target?.kind === MEDIA_TASK ? c.target.color : "#6b7280" }} />
    );
  return (
    <Link
      href={conversationHref(c)}
      aria-label={[title, detail, unread ? `${c.unread} ${c.unread === 1 ? "não lida" : "não lidas"}` : null, c.resolved ? "resolvida" : null, `última de ${c.last.authorName}: ${c.last.body}`]
        .filter(Boolean)
        .join(", ")}
      className={ROW}
    >
      <span className="flex items-start gap-3">
        <span className={cn("line-clamp-2 min-w-0 flex-1 text-sm leading-5", unread ? "font-semibold text-foreground" : "font-medium", c.resolved && !unread && "text-muted-foreground")}>
          {title}
        </span>
        <span className={cn("shrink-0 text-xs leading-5", unread ? "font-medium text-secondary" : "text-muted-foreground")}>{formatCommentTime(c.lastAt)}</span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground">
        {dot}
        <span className="truncate">{detail}</span>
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
          <span aria-hidden="true" className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-secondary px-1.5 text-xs font-semibold text-secondary-foreground">
            {c.unread}
          </span>
        )}
      </span>
    </Link>
  );
}

/** Notificação do Admin (hoje, novos cadastros; os não lidos vêm agrupados num item só). */
function AdminRow({ n }: { n: NotificationItem }) {
  const names = (n.users ?? []).map((u) => u.name || u.email || "Sem nome");
  const shown = names.slice(0, 3).join(", ") + (names.length > 3 ? ` e mais ${names.length - 3}` : "");
  const title = names.length > 1 ? `${names.length} novos cadastros` : "Novo cadastro";
  const body = (
    <>
      <span className="flex items-start gap-3">
        <span className={cn("min-w-0 flex-1 text-sm leading-5", n.unread ? "font-semibold text-foreground" : "font-medium text-muted-foreground")}>{title}</span>
        <span className={cn("shrink-0 text-xs leading-5", n.unread ? "font-medium text-secondary" : "text-muted-foreground")}>{formatCommentTime(n.createdAt)}</span>
      </span>
      {shown && <span className="truncate text-sm leading-5 text-muted-foreground">{shown}</span>}
    </>
  );
  return n.href ? (
    <Link href={n.href} className={ROW}>
      {body}
    </Link>
  ) : (
    <div className={ROW}>{body}</div>
  );
}
