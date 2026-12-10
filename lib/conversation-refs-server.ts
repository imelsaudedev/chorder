import { computeUnitTypeNumbers } from "@/components/song/unit-numbering";
import { MEDIA_TASK, SONG_BLOCK, conversationKey, songBlockRef, type ConversationKind } from "@/lib/conversation-kinds";
import { firstLyricLine } from "@/lib/first-lyric-line";
import { entryTasks } from "@/lib/media-tasks";
import { getServiceMedia } from "@/lib/service-media";
import prisma from "@/prisma/client";
import type { SongUnitType } from "@prisma/client";

/** De que trata uma conversa, em dados (a tela monta o texto, com os nomes traduzidos dos blocos). */
export type ConversationTargetInfo =
  | { kind: typeof MEDIA_TASK; taskText: string; functionName: string; color: string }
  | { kind: typeof SONG_BLOCK; blockType: SongUnitType; blockNumber: number; songTitle: string; firstLine: string };

type PlanUnit = { type?: unknown; arrangementId?: unknown; metadata?: { title?: unknown } | null };

/** Unidades do plano (todas as seções, em ordem). */
function planUnits(plan: unknown): PlanUnit[] {
  const sections = (plan as { sections?: { units?: PlanUnit[] }[] } | null)?.sections;
  const out: PlanUnit[] = [];
  for (const section of Array.isArray(sections) ? sections : []) {
    for (const unit of Array.isArray(section?.units) ? section.units : []) if (unit) out.push(unit);
  }
  return out;
}

/**
 * Para uma liturgia e os tipos de conversa pedidos: as referências que ainda existem (tarefa ou bloco removido,
 * música fora do plano: a conversa some da tela, o comentário fica no banco) e, se pedido, de que trata cada uma.
 */
export async function loadConversationRefs(
  service: { id: number; plan: unknown },
  kinds: readonly ConversationKind[],
  { withTargets = false } = {}
): Promise<{ active: Map<ConversationKind, Set<string>>; targets: Map<string, ConversationTargetInfo> }> {
  const active = new Map<ConversationKind, Set<string>>();
  const targets = new Map<string, ConversationTargetInfo>();

  if (kinds.includes(MEDIA_TASK)) {
    const [media, functions] = await Promise.all([
      getServiceMedia(service.id),
      withTargets ? prisma.mediaFunction.findMany({ select: { id: true, name: true, color: true } }) : Promise.resolve([]),
    ]);
    const fnById = new Map(functions.map((f) => [f.id, f]));
    const ids = new Set<string>();
    for (const list of Object.values(media.data.entries ?? {})) {
      for (const entry of list ?? []) {
        for (const task of entryTasks(entry)) {
          ids.add(task.id);
          if (withTargets) {
            const fn = fnById.get(entry.functionId);
            targets.set(conversationKey(MEDIA_TASK, task.id), {
              kind: MEDIA_TASK,
              taskText: task.text || task.file,
              functionName: fn?.name ?? "Sem função",
              color: fn?.color ?? "#6b7280",
            });
          }
        }
      }
    }
    active.set(MEDIA_TASK, ids);
  }

  if (kinds.includes(SONG_BLOCK)) {
    const songs = planUnits(service.plan).filter((u): u is PlanUnit & { arrangementId: number } => typeof u.arrangementId === "number");
    const ids = [...new Set(songs.map((u) => u.arrangementId))];
    const refs = new Set<string>();
    if (ids.length > 0) {
      const [units, arrangements] = await Promise.all([
        prisma.songUnit.findMany({
          where: { arrangementId: { in: ids } },
          orderBy: [{ arrangementId: "asc" }, { order: "asc" }],
          select: { arrangementId: true, uid: true, type: true, content: true },
        }),
        withTargets
          ? prisma.songArrangement.findMany({ where: { id: { in: ids } }, select: { id: true, song: { select: { title: true } } } })
          : Promise.resolve([]),
      ]);
      const songTitle = new Map(arrangements.map((a) => [a.id, a.song?.title ?? ""]));
      for (const unit of songs) {
        const custom = typeof unit.metadata?.title === "string" ? unit.metadata.title.trim() : "";
        if (custom) songTitle.set(unit.arrangementId, custom);
      }
      const byArrangement = new Map<number, typeof units>();
      for (const u of units) byArrangement.set(u.arrangementId, [...(byArrangement.get(u.arrangementId) ?? []), u]);
      for (const [arrangementId, list] of byArrangement) {
        const numbers = computeUnitTypeNumbers(list.map((u) => u.type));
        list.forEach((u, i) => {
          const ref = songBlockRef(arrangementId, u.uid);
          refs.add(ref);
          if (withTargets) {
            targets.set(conversationKey(SONG_BLOCK, ref), {
              kind: SONG_BLOCK,
              blockType: u.type,
              blockNumber: numbers[i],
              songTitle: songTitle.get(arrangementId) || "Música",
              firstLine: firstLyricLine(u.content),
            });
          }
        });
      }
    }
    active.set(SONG_BLOCK, refs);
  }

  return { active, targets };
}
