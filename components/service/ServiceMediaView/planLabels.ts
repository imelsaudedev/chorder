import { UNIT_CONFIG, ServiceUnitTypeValue } from "@/components/service/ServicePlanEditor/unitConfig";
import { summarizeUnit, type AvisosMeta } from "@/components/service/ServicePlanEditor/unitSummary";
import { avisoKey } from "@/lib/media-keys";
import type { ClientService } from "@/prisma/models";
import type { MediaLabel } from "@/schemas/service-media";

/**
 * De onde cada chave do plano vem hoje: o título do item e, nos avisos, o texto do aviso. É gravado junto das
 * ações para a seção "Removidos do Roteiro" saber a que elas pertenciam depois que o item ou aviso sai do Roteiro.
 */
export function planLabels(plan: ClientService["plan"] | null | undefined): Record<string, MediaLabel> {
  const labels: Record<string, MediaLabel> = {};
  for (const section of plan?.sections ?? []) {
    for (const unit of section.units ?? []) {
      const config = UNIT_CONFIG[unit.type as ServiceUnitTypeValue];
      const summary = summarizeUnit(unit, config?.label ?? unit.type);
      const title = (summary.title ?? summary.placeholder).slice(0, 200);
      labels[unit.clientId] = { title, aviso: "" };
      if (unit.type === "AVISOS") {
        for (const item of (unit.metadata as AvisosMeta | null)?.items ?? []) {
          labels[avisoKey(unit.clientId, item.id)] = { title, aviso: item.text.slice(0, 300) };
        }
      }
    }
  }
  return labels;
}
