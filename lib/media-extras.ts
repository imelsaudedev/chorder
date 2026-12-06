import type { MediaOnlyItem } from "@/schemas/service-media";

export type TimeRange = { start: Date; end: Date };

const MIN = 60_000;

/**
 * Horários dos itens só da Mídia, em sequência. Pré-culto: o último termina quando o culto começa e os anteriores
 * vêm antes dele, um colado no outro. Pós-culto: o primeiro começa no término previsto do culto e os seguintes
 * vêm depois. Duração vazia conta como zero. Sem horário do culto, nenhum horário.
 */
export function mediaOnlyRanges(
  kind: "pre" | "pos",
  items: Pick<MediaOnlyItem, "durationMin">[],
  cultoStart: Date | null,
  cultoEnd: Date | null
): (TimeRange | null)[] {
  const minutes = items.map((i) => i.durationMin ?? 0);
  if (kind === "pre") {
    if (!cultoStart) return items.map(() => null);
    const out: TimeRange[] = new Array(items.length);
    let end = cultoStart.getTime();
    for (let i = items.length - 1; i >= 0; i--) {
      const start = end - minutes[i] * MIN;
      out[i] = { start: new Date(start), end: new Date(end) };
      end = start;
    }
    return out;
  }
  if (!cultoEnd) return items.map(() => null);
  let start = cultoEnd.getTime();
  return minutes.map((m) => {
    const range = { start: new Date(start), end: new Date(start + m * MIN) };
    start += m * MIN;
    return range;
  });
}
