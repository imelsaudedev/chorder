import { conversationKey, usableKinds, type ConversationKind } from "@/lib/conversation-kinds";
import { loadConversationRefs, type ConversationTargetInfo } from "@/lib/conversation-refs-server";
import { summarizeConversations } from "@/lib/conversations";
import { getNotificationsForUser, type NotificationsResponse } from "@/lib/notifications";
import { canAccessAdmin } from "@/lib/permissions";
import prisma from "@/prisma/client";
import { visibleServicesWhere } from "@/prisma/data";
import type { UserRole } from "@prisma/client";

// Central única de notificações (item "Notificações" da barra): as conversas de que a pessoa participa, de todas
// as liturgias, e as notificações do Admin, na mesma lista com um separador. Mesmas regras da central de cada
// liturgia (`lib/conversations.ts`: participa quem comentou; novidade é o que outros escreveram depois da leitura).

/** Liturgias consideradas: de até este número de dias atrás em diante (e as futuras). Mantém a consulta leve. */
export const INBOX_PAST_DAYS = 45;
/** Máximo de conversas na lista. */
export const INBOX_MAX_CONVERSATIONS = 50;

export type InboxConversation = {
  kind: ConversationKind;
  ref: string;
  service: { slug: string; title: string | null; date: string };
  lastAt: string;
  last: { authorName: string; body: string };
  unread: number;
  resolved: boolean;
  target: ConversationTargetInfo | null;
};

export type InboxResponse = {
  conversations: InboxConversation[];
  /** Notificações do Admin (só para o Admin). */
  admin: NotificationsResponse | null;
  /** Número do item da barra: conversas com resposta nova + notificações do Admin não lidas. */
  unreadCount: number;
};

/** A pessoa tem algo para ver na central (usa algum tipo de conversa ou é Admin): o item aparece na barra. */
export function hasInbox(roles: readonly UserRole[] | null | undefined): boolean {
  return usableKinds(roles).length > 0 || canAccessAdmin(roles);
}

export async function getInbox(userId: string, roles: readonly UserRole[]): Promise<InboxResponse> {
  const kinds = usableKinds(roles);
  const isAdmin = canAccessAdmin(roles);
  const since = new Date(Date.now() - INBOX_PAST_DAYS * 86_400_000);

  const [conversations, admin] = await Promise.all([
    kinds.length > 0 ? participatingConversations(userId, kinds, since) : Promise.resolve([]),
    isAdmin ? getNotificationsForUser(userId).catch(() => null) : Promise.resolve(null),
  ]);

  return {
    conversations,
    admin,
    unreadCount: conversations.filter((c) => c.unread > 0).length + (admin?.unreadCount ?? 0),
  };
}

async function participatingConversations(userId: string, kinds: ConversationKind[], since: Date): Promise<InboxConversation[]> {
  // Onde a pessoa comentou: liturgias da igreja (as conversas só existem lá) que ela ainda enxerga (mesma regra das
  // listas: rascunho só de quem criou ou recebeu), não apagadas, recentes ou futuras.
  const mine = await prisma.mediaComment.findMany({
    where: { authorId: userId, kind: { in: kinds }, service: { ...visibleServicesWhere(userId, "CHURCH"), date: { gte: since } } },
    distinct: ["serviceId", "kind", "taskId"],
    select: { serviceId: true, kind: true, taskId: true },
  });
  if (mine.length === 0) return [];
  const serviceIds = [...new Set(mine.map((m) => m.serviceId))];

  const [services, comments, states, reads] = await Promise.all([
    prisma.service.findMany({ where: { id: { in: serviceIds } }, select: { id: true, slug: true, title: true, date: true, plan: true } }),
    prisma.mediaComment.findMany({
      where: { serviceId: { in: serviceIds }, kind: { in: kinds } },
      select: { serviceId: true, kind: true, taskId: true, body: true, createdAt: true, authorId: true, authorName: true, author: { select: { name: true } } },
    }),
    prisma.conversationState.findMany({
      where: { serviceId: { in: serviceIds }, kind: { in: kinds } },
      select: { serviceId: true, kind: true, ref: true, resolvedAt: true, resolvedByName: true, resolvedBy: { select: { name: true } } },
    }),
    prisma.conversationRead.findMany({
      where: { userId, serviceId: { in: serviceIds }, kind: { in: kinds } },
      select: { serviceId: true, kind: true, ref: true, readAt: true },
    }),
  ]);

  const out: InboxConversation[] = [];
  await Promise.all(
    services.map(async (service) => {
      const { active, targets } = await loadConversationRefs(service, kinds, { withTargets: true });
      const summary = summarizeConversations({
        comments: comments.filter((c) => c.serviceId === service.id),
        states: states.filter((s) => s.serviceId === service.id),
        reads: reads.filter((r) => r.serviceId === service.id),
        activeRefs: active,
        viewerId: userId,
      });
      for (const c of summary.conversations) {
        if (!c.participating) continue;
        out.push({
          kind: c.kind,
          ref: c.ref,
          service: { slug: service.slug, title: service.title, date: service.date.toISOString() },
          lastAt: c.lastAt,
          last: c.last,
          unread: c.unread,
          resolved: !!c.resolved,
          target: targets.get(conversationKey(c.kind, c.ref)) ?? null,
        });
      }
    })
  );

  // Com resposta nova primeiro; depois, da mais recente para a mais antiga.
  out.sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || b.lastAt.localeCompare(a.lastAt));
  return out.slice(0, INBOX_MAX_CONVERSATIONS);
}
