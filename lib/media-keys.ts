/**
 * Chaves das notas da Mídia no plano: o item do roteiro (`clientId`) e, nos itens de avisos, cada aviso
 * (`<clientId>#<idDoAviso>`). Sem importar o banco: serve para o servidor e para a tela.
 */
export const avisoKey = (unitClientId: string, avisoId: string) => `${unitClientId}#${avisoId}`;

/**
 * Itens que só existem na aba Mídia, sem item no Roteiro: antes e depois do culto. Chaves reservadas (o `@` não
 * aparece nos ids do plano); nunca contam como "Removidos do Roteiro".
 */
export const MEDIA_PRE_KEY = "@pre-culto";
export const MEDIA_POS_KEY = "@pos-culto";
export const MEDIA_ONLY_KEYS: ReadonlySet<string> = new Set([MEDIA_PRE_KEY, MEDIA_POS_KEY]);

type PlanLike = {
  sections?: { units?: { clientId?: unknown; type?: unknown; metadata?: unknown }[] }[];
} | null | undefined;

/** Todas as chaves que existem hoje no plano (itens e avisos). */
export function planEntryKeys(plan: unknown): Set<string> {
  const keys = new Set<string>();
  for (const section of (plan as PlanLike)?.sections ?? []) {
    for (const unit of section.units ?? []) {
      if (typeof unit.clientId !== "string") continue;
      keys.add(unit.clientId);
      if (unit.type === "AVISOS") {
        const items = (unit.metadata as { items?: { id?: unknown }[] } | null)?.items ?? [];
        for (const item of items) if (typeof item.id === "string") keys.add(avisoKey(unit.clientId, item.id));
      }
    }
  }
  return keys;
}

/** Chaves com notas que já não existem no plano (item ou aviso removido no Roteiro); pré e pós-culto não contam. */
export function orphanKeys(entries: Record<string, unknown[]>, plan: unknown): string[] {
  const valid = planEntryKeys(plan);
  return Object.keys(entries).filter((k) => !valid.has(k) && !MEDIA_ONLY_KEYS.has(k) && (entries[k]?.length ?? 0) > 0);
}
