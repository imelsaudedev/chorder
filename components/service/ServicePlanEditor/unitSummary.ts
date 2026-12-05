import { transposeChord } from "@/chopro/music";
import { ClientServiceSection, ClientServiceUnit } from "@/prisma/models";

export type FalaMeta = { speaker?: string | null; description?: string | null };
export type LeituraMeta = { speaker?: string | null; version?: string | null; text?: string | null };
export type SermaoMeta = {
  preacher?: string | null;
  /** Conta do pregador, quando escolhido entre as pessoas do sistema. */
  preacherId?: string | null;
  reference?: string | null;
  description?: string | null;
};
export type AvisosMeta = { items?: { id: string; text: string }[] };
export type OutroMeta = { description?: string | null };
/**
 * Vídeo e Encenação usam os mesmos nomes do Outro (`label`, `description`) e da Fala
 * (`speaker`): se um dia for preciso convertê-los em Outro, o que aparece na tela fica.
 */
export type VideoMeta = { link?: string | null; description?: string | null };
export type EncenacaoMeta = { speaker?: string | null; description?: string | null };
/**
 * Item de música, só para esta liturgia (a música em si não muda):
 *  - `title`: título próprio, no lugar do título cadastrado;
 *  - `comment`: comentário, que aparece abaixo do título como os sub-itens;
 *  - `speaker`: quem faz (quem puxa a música), que aparece abaixo do título na lista.
 */
export type SongMeta = { title?: string | null; comment?: string | null; speaker?: string | null };

/** Título da música nesta liturgia: o próprio, se houver; senão o cadastrado. */
export function songDisplayTitle(unit: ClientServiceUnit): string {
  const custom = (unit.metadata as SongMeta | null)?.title?.trim();
  return custom || unit.arrangement?.song?.title || "";
}

/**
 * "plan": culto de verdade — um item só está completo quando tem o conteúdo que o
 * torna útil (música escolhida, quem faz, versão...).
 * "template": esqueleto — título e duração já são o conteúdo; nada é "pendente".
 */
export type PlanMode = "plan" | "template";

export type UnitSummary = {
  /** Texto principal (título da música, rótulo do item...). Nulo quando não há nada a mostrar. */
  title: string | null;
  /** Complemento abaixo do título: quem faz, versão, pregador... */
  subtitle: string | null;
  /** Música: arranjo (quando tem nome) e tom, já transposto. Fica fora da lista; o Palco mostra. */
  musical: string | null;
  /** Texto de apoio (descrição, texto da leitura). */
  detail: string | null;
  /** Sub-itens de avisos. */
  bullets: string[];
  /** Link ou arquivo do item (vídeo): aparece no Roteiro e na Mídia. */
  link: string | null;
  /** Chamada exibida quando não há título. */
  placeholder: string;
  /** O item ainda precisa de algo para ficar completo (só no modo "plan"). */
  pending: boolean;
  /** O que falta, quando já há título mas o item continua pendente. */
  hint: string | null;
};

const PLACEHOLDER: Record<string, string> = {
  SONG: "Adicione uma música",
  FALA: "Adicione uma fala",
  ORACAO: "Adicione uma oração",
  LEITURA: "Adicione uma leitura",
  SERMAO: "Adicione um sermão",
  AVISOS: "Adicione avisos",
  VIDEO: "Adicione um vídeo",
  ENCENACAO: "Adicione uma encenação",
  OUTRO: "Adicione um item",
};

export function summarizeUnit(
  unit: ClientServiceUnit,
  typeLabel: string,
  mode: PlanMode = "plan"
): UnitSummary {
  const placeholder = PLACEHOLDER[unit.type] ?? "Preencher item";
  const typedLabel = unit.label?.trim() || null;
  const isTemplate = mode === "template";

  const base = { detail: null, bullets: [] as string[], link: null, musical: null, placeholder, pending: false, hint: null };

  switch (unit.type) {
    case "SONG": {
      if (isTemplate) {
        // No template a música é só um espaço (com título opcional); nada é escolhido.
        return { ...base, title: typedLabel ?? typeLabel, subtitle: null };
      }
      const songTitle = unit.arrangement?.song?.title ?? null;
      const meta = unit.metadata as SongMeta | null;
      const title = songTitle ? songDisplayTitle(unit) : null;
      // Na lista, abaixo do título, vem quem faz. Arranjo (quando tem nome) e tom, já com a
      // transposição do plano, ficam em `musical`, para quem toca (Palco).
      const arrangement = unit.arrangement;
      const key = arrangement?.key
        ? transposeChord(arrangement.key, arrangement.key, unit.semitoneTranspose ?? 0)
        : null;
      const musical = [arrangement?.name?.trim() || null, key ? `Tom ${key}` : null]
        .filter(Boolean)
        .join(" · ");
      const comment = meta?.comment?.trim() || null;
      return {
        ...base,
        title,
        subtitle: title ? meta?.speaker?.trim() || null : null,
        musical: title && musical ? musical : null,
        detail: title ? comment : null,
        // Espaço vindo de um template com título ("Música de abertura"): mostra o título na chamada.
        placeholder: !title && typedLabel ? `${placeholder} · ${typedLabel}` : placeholder,
        pending: !title,
      };
    }
    case "FALA":
    case "ORACAO": {
      const meta = unit.metadata as FalaMeta | null;
      const speaker = meta?.speaker?.trim() || null;
      const missing = !speaker && !isTemplate;
      return {
        ...base,
        title: typedLabel ?? (speaker || isTemplate ? typeLabel : null),
        subtitle: speaker,
        detail: meta?.description ?? null,
        pending: missing,
        hint: missing && typedLabel ? "Falta definir quem faz" : null,
      };
    }
    case "LEITURA": {
      const meta = unit.metadata as LeituraMeta | null;
      const version = meta?.version?.trim() || null;
      const speaker = meta?.speaker?.trim() || null;
      const missing = !version && !isTemplate;
      return {
        ...base,
        title: typedLabel ?? (version || isTemplate ? typeLabel : null),
        // Quem lê e a versão, lado a lado na lista.
        subtitle: [speaker, version].filter(Boolean).join(" · ") || null,
        detail: meta?.text ?? null,
        pending: missing,
        hint: missing && typedLabel ? "Falta definir a versão" : null,
      };
    }
    case "SERMAO": {
      const meta = unit.metadata as SermaoMeta | null;
      const preacher = meta?.preacher?.trim() || null;
      const reference = meta?.reference?.trim() || null;
      const missing = !preacher && !isTemplate;
      return {
        ...base,
        title: typedLabel ?? (preacher || isTemplate ? typeLabel : null),
        // Pregador e referência bíblica lado a lado na lista.
        subtitle: [preacher, reference].filter(Boolean).join(" · ") || null,
        detail: meta?.description ?? null,
        pending: missing,
        hint: missing && typedLabel ? "Falta definir o pregador" : null,
      };
    }
    case "AVISOS": {
      const items = ((unit.metadata as AvisosMeta | null)?.items ?? []).filter((i) => i.text.trim());
      const hasItems = items.length > 0;
      return {
        ...base,
        title: hasItems || isTemplate ? "Avisos" : null,
        subtitle: hasItems ? `${items.length} ${items.length === 1 ? "item" : "itens"}` : null,
        bullets: items.map((i) => i.text),
        pending: !hasItems && !isTemplate,
      };
    }
    case "VIDEO": {
      // O título diz que vídeo é; o link (ou nome do arquivo) é opcional e vai para a Mídia.
      const meta = unit.metadata as VideoMeta | null;
      const missing = !typedLabel && !isTemplate;
      return {
        ...base,
        title: typedLabel ?? (isTemplate ? typeLabel : null),
        subtitle: null,
        detail: meta?.description ?? null,
        link: meta?.link?.trim() || null,
        pending: missing,
      };
    }
    case "ENCENACAO": {
      // Precisa do título e de quem faz (grupo ou responsável, texto livre).
      const meta = unit.metadata as EncenacaoMeta | null;
      const speaker = meta?.speaker?.trim() || null;
      const missingSpeaker = !speaker && !isTemplate;
      return {
        ...base,
        title: typedLabel ?? (isTemplate ? typeLabel : null),
        subtitle: speaker,
        detail: meta?.description ?? null,
        pending: (!typedLabel && !isTemplate) || missingSpeaker,
        hint: missingSpeaker && typedLabel ? "Falta definir quem faz" : null,
      };
    }
    case "OUTRO": {
      // Item genérico: o título é o que o torna útil; sem ele o item fica pendente.
      const meta = unit.metadata as OutroMeta | null;
      const missing = !typedLabel && !isTemplate;
      return {
        ...base,
        title: typedLabel ?? (isTemplate ? typeLabel : null),
        subtitle: null,
        detail: meta?.description ?? null,
        pending: missing,
      };
    }
    default:
      return { ...base, title: typedLabel ?? typeLabel, subtitle: null };
  }
}

export function isUnitPending(unit: ClientServiceUnit): boolean {
  return summarizeUnit(unit, "").pending;
}

export function countPlanProgress(sections: ClientServiceSection[]): { filled: number; total: number } {
  let filled = 0;
  let total = 0;
  for (const section of sections) {
    for (const unit of section.units ?? []) {
      total += 1;
      if (!isUnitPending(unit)) filled += 1;
    }
  }
  return { filled, total };
}

export const SECTION_TYPE_LABEL = {
  PRE_CULTO: "Pré-culto",
  CULTO: "Culto",
  POS_CULTO: "Pós-culto",
  ESPECIAL: "Especial",
} as const;
