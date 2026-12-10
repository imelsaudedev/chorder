"use client";

import { useConversationsPanel } from "@/components/service/conversations/ConversationsProvider";
import { useConversations } from "@/components/service/conversations/useConversations";
import { Button } from "@/components/ui/button";
import { MessagesSquare } from "lucide-react";
import { headerActionClass } from "./headerAction";

/**
 * Abre e fecha a central de conversas da liturgia (Mídia e Admin), em qualquer aba. O número (azul) conta as
 * conversas de que a pessoa participa com resposta não lida; novidade só nas dos outros vira um ponto cinza.
 */
export default function ConversationsButton() {
  const ctx = useConversationsPanel();
  const { forYouUnread, othersUnread } = useConversations(ctx.slug, ctx.enabled);
  if (!ctx.enabled) return null;

  const label =
    forYouUnread > 0
      ? `Conversas: ${forYouUnread} com resposta nova para você`
      : othersUnread > 0
        ? "Conversas: há novidade em conversas de outras pessoas"
        : "Conversas";

  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={label}
      aria-pressed={ctx.panelOpen}
      title="Conversas"
      onClick={() => ctx.setPanelOpen(!ctx.panelOpen)}
      className={`${headerActionClass} aria-pressed:bg-muted/30`}
    >
      <span className="relative inline-flex">
        <MessagesSquare aria-hidden="true" />
        {forYouUnread > 0 ? (
          <span
            key={forYouUnread}
            aria-hidden="true"
            className="absolute -top-1.5 -right-2 min-w-4 animate-motion-appear rounded-full border-2 border-background bg-secondary px-1 text-center text-[10px] leading-3 font-semibold text-secondary-foreground box-content"
          >
            {forYouUnread}
          </span>
        ) : (
          othersUnread > 0 && (
            <span aria-hidden="true" className="absolute -top-0.5 -right-1 size-2 rounded-full border-2 border-background bg-muted-foreground box-content" />
          )
        )}
      </span>
      <span className="hidden sm:inline">Conversas</span>
    </Button>
  );
}
