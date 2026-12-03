import { ClientServiceSection, ClientServiceTemplate, ClientServiceUnit, ServiceSectionType } from "@/prisma/models";
import { mediaSeedSchema, type MediaSeed } from "@/schemas/service-media";

type RawUnit = {
  type: string;
  label?: string | null;
  durationMin?: number | null;
  metadata?: unknown;
  /** Ações da Mídia pré-salvas neste item. */
  media?: unknown;
};

type RawSection = {
  type: string;
  label: string;
  units?: RawUnit[];
};

type TemplateItems = {
  sections?: RawSection[];
  defaultStartTime?: string;
};

/** Lê as ações da Mídia pré-salvas de um item do modelo, descartando as inválidas. */
export function readTemplateMedia(value: unknown): MediaSeed[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const parsed = mediaSeedSchema.safeParse(v);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * O JSON que o modelo guarda: só o esqueleto (tipo, rótulo, duração, metadados) e, em cada item, as ações da Mídia
 * pré-salvas. Sem ids nem ordem. É o inverso de `buildSectionsFromTemplate`: tudo o que ela lê precisa voltar aqui,
 * senão salvar o modelo apagaria o que o editor não conhece.
 */
export function buildTemplateItems(defaultStartTime: string, sections: ClientServiceSection[]) {
  return {
    defaultStartTime,
    sections: sections.map((section) => ({
      type: section.type,
      label: section.label,
      units: (section.units ?? []).map((unit) => ({
        type: unit.type,
        label: unit.label ?? null,
        durationMin: unit.durationMin ?? null,
        metadata: unit.metadata ?? null,
        ...(unit.mediaSeed?.length ? { media: unit.mediaSeed } : {}),
      })),
    })),
  };
}

/** Quantas ações da Mídia o modelo traz, somando todos os itens. */
export function countTemplateMedia(template: ClientServiceTemplate): number {
  const items = template.items as TemplateItems | null;
  return (items?.sections ?? []).reduce(
    (sum, section) => sum + (section.units ?? []).reduce((s, u) => s + readTemplateMedia(u.media).length, 0),
    0
  );
}

export function buildSectionsFromTemplate(
  template: ClientServiceTemplate
): ClientServiceSection[] {
  const items = template.items as TemplateItems | null;
  return (items?.sections ?? []).map((s, i) => ({
    id: crypto.randomUUID(),
    type: s.type as ServiceSectionType,
    label: s.label,
    order: i + 1,
    units: (s.units ?? []).map((u, j) => ({
      clientId: crypto.randomUUID(),
      type: u.type as ClientServiceUnit["type"],
      label: u.label ?? null,
      order: j + 1,
      durationMin: u.durationMin ?? null,
      metadata: u.metadata ?? null,
      arrangementId: null,
      semitoneTranspose: null,
      ...(readTemplateMedia(u.media).length > 0 ? { mediaSeed: readTemplateMedia(u.media) } : {}),
    })),
  }));
}

export function getTemplateDefaultStartTime(
  template: ClientServiceTemplate
): string | null {
  const items = template.items as TemplateItems | null;
  return items?.defaultStartTime ?? null;
}

function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = Math.round(total % 60);
  return minutes === 0 ? `${hours}h` : `${hours}h${String(minutes).padStart(2, "0")}`;
}

/** Resumo curto do template: "3 seções · 14 itens · 5 ações da Mídia · 1h20 · 09:00". */
export function summarizeTemplate(template: ClientServiceTemplate): string {
  const items = template.items as TemplateItems | null;
  const sections = items?.sections ?? [];
  const units = sections.flatMap((section) => section.units ?? []);
  const totalMinutes = units.reduce((sum, unit) => sum + (unit.durationMin ?? 0), 0);

  const mediaCount = countTemplateMedia(template);

  return [
    `${sections.length} ${sections.length === 1 ? "seção" : "seções"}`,
    `${units.length} ${units.length === 1 ? "item" : "itens"}`,
    mediaCount > 0 ? `${mediaCount} ${mediaCount === 1 ? "ação" : "ações"} da Mídia` : null,
    totalMinutes > 0 ? formatMinutes(totalMinutes) : null,
    items?.defaultStartTime ?? null,
  ]
    .filter(Boolean)
    .join(" · ");
}
