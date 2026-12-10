"use client";

import { useConversationsPanel } from "@/components/service/conversations/ConversationsProvider";
import { useConversations } from "@/components/service/conversations/useConversations";
import TaskComments from "@/components/service/ServiceMediaView/TaskComments";
import { useMediaComments } from "@/components/service/ServiceMediaView/useMediaComments";
import { unitColorClasses } from "@/components/song/unit-colors";
import { bubbleState } from "@/lib/conversations";
import { SONG_BLOCK, songBlockRef } from "@/lib/conversation-kinds";
import type { MediaCommentView } from "@/lib/media-comments";
import type { ClientArrangement } from "@/prisma/models";
import { useCallback, useMemo, type ReactNode } from "react";

/** O que a cifra (`ArrangementView`) recebe para mostrar o balão no cabeçalho de cada bloco. */
export type SongBlockCommentProps = {
  renderUnitAction?: (index: number, label: string) => ReactNode;
  unitAnchor?: (index: number) => string | undefined;
};

/**
 * Comentários nos blocos das cifras da liturgia (aba Cifras; nunca no Modo Palco), para quem usa as conversas dos
 * blocos (Louvor, Mídia e Admin). Uma consulta para a página toda; `forArrangement` monta, para cada música, o balão
 * de cada bloco (preso ao bloco pelo uid, que sobrevive aos salvamentos) e a marca que a central usa para achá-lo.
 */
export function useSongBlockComments() {
  const panel = useConversationsPanel();
  const enabled = panel.enabled && panel.kinds.includes(SONG_BLOCK);
  const api = useMediaComments(panel.slug, enabled, SONG_BLOCK);
  const conversations = useConversations(panel.slug, enabled);

  const byRef = useMemo(() => {
    const out = new Map<string, MediaCommentView[]>();
    for (const c of api.comments) out.set(c.taskId, [...(out.get(c.taskId) ?? []), c]);
    return out;
  }, [api.comments]);

  const forArrangement = useCallback(
    (arrangement: ClientArrangement | null | undefined, songTitle: string): SongBlockCommentProps => {
      const arrangementId = arrangement?.id;
      if (!enabled || arrangementId == null) return {};
      const units = arrangement?.units ?? [];
      const refOf = (index: number) => {
        const uid = units[index]?.uid;
        return uid ? songBlockRef(arrangementId, uid) : undefined;
      };
      return {
        unitAnchor: refOf,
        renderUnitAction: (index, label) => {
          const ref = refOf(index);
          const unit = units[index];
          if (!ref || !unit) return null;
          const summary = conversations.get(SONG_BLOCK, ref);
          return (
            <TaskComments
              kind={SONG_BLOCK}
              taskId={ref}
              anchorSelector="[data-song-block]"
              label={songTitle ? `${label} de ${songTitle}` : label}
              fnName={label}
              dotClassName={unitColorClasses[unit.type].circleBackground}
              // Marcador e botão de comentar nas cores do bloco (a pílula como a da repetição, ×2)
              tone={{ marker: unitColorClasses[unit.type].repeatBadge, add: unitColorClasses[unit.type].text }}
              comments={byRef.get(ref) ?? []}
              state={bubbleState(summary)}
              resolved={summary?.resolved ?? null}
              onOpened={() => conversations.markRead(SONG_BLOCK, [ref])}
              onResolve={() => conversations.resolve(SONG_BLOCK, ref)}
              onReopen={() => conversations.reopen(SONG_BLOCK, ref)}
              onSend={(body) => api.add(ref, body)}
              onEdit={api.edit}
              onDelete={api.remove}
            />
          );
        },
      };
    },
    [enabled, byRef, conversations, api]
  );

  return { enabled, forArrangement };
}
