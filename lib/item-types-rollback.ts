// Conversão de Vídeo e Encenação em Outro, só para o caso de voltar a um deploy
// anterior a esses tipos (o Zod antigo recusaria salvar a liturgia inteira).
// Usada por `prisma/seed/rollback-video-encenacao.ts`; nada no app a chama.
//
// Sem perda do que aparece na tela: título e duração ficam; o link do vídeo e
// quem faz a encenação vão para o começo da descrição. Os campos originais
// continuam no metadata, com `convertedFrom`, para dar para desfazer.

export const NEW_ITEM_TYPES = ["VIDEO", "ENCENACAO"] as const;

type Unit = { type?: unknown; metadata?: unknown; [key: string]: unknown };
type Meta = { link?: string | null; speaker?: string | null; description?: string | null; [key: string]: unknown };

function convertUnit(unit: Unit): Unit {
  if (unit.type !== "VIDEO" && unit.type !== "ENCENACAO") return unit;
  const meta = (unit.metadata && typeof unit.metadata === "object" ? unit.metadata : {}) as Meta;
  const prefix =
    unit.type === "VIDEO"
      ? meta.link?.trim()
        ? `Vídeo: ${meta.link.trim()}`
        : "Vídeo"
      : meta.speaker?.trim()
        ? `Encenação · ${meta.speaker.trim()}`
        : "Encenação";
  const description = [prefix, meta.description?.trim()].filter(Boolean).join("\n");
  return { ...unit, type: "OUTRO", metadata: { ...meta, description, convertedFrom: unit.type } };
}

/**
 * Converte os itens de um plano (`Service.plan`) ou dos itens de um modelo
 * (`ServiceTemplate.items`): os dois têm `sections[].units[]`. Devolve `null`
 * quando não há nada a converter, para o script não regravar à toa.
 */
export function convertNewItemTypes(json: unknown): { json: unknown; converted: number } | null {
  if (!json || typeof json !== "object") return null;
  const sections = (json as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) return null;
  let converted = 0;
  const nextSections = sections.map((section) => {
    const units = (section as { units?: unknown })?.units;
    if (!Array.isArray(units)) return section;
    return {
      ...(section as object),
      units: units.map((unit: Unit) => {
        const next = convertUnit(unit);
        if (next !== unit) converted++;
        return next;
      }),
    };
  });
  return converted > 0 ? { json: { ...(json as object), sections: nextSections }, converted } : null;
}
