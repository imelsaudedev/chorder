/**
 * Id estável dos blocos da cifra (`SongUnit.uid`). Salvar a cifra apaga e recria as linhas, então o `id` do banco
 * muda a cada salvamento; o `uid` vai junto com o bloco e o identifica entre salvamentos (reordenar, editar o
 * conteúdo, corrigir um acorde). É a âncora dos comentários no bloco e dos blocos minimizados.
 */

/** Um uid novo. `crypto.randomUUID` só existe em HTTPS; em `http://<ip>` (teste na rede local) usa outra fonte. */
export function newUnitUid(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Garante um uid em cada bloco e nenhum repetido na lista: preenche o que falta (abas abertas antes do deploy,
 * rascunhos guardados no aparelho) e troca o repetido (mantém o primeiro). Devolve a mesma lista se nada mudou.
 */
export function withUnitUids<T extends { uid?: string | null }>(units: T[]): (T & { uid: string })[];
export function withUnitUids<T extends { uid?: string | null }>(units: T[] | undefined): (T & { uid: string })[] | undefined;
export function withUnitUids<T extends { uid?: string | null }>(units: T[] | undefined) {
  if (!Array.isArray(units)) return units;
  const seen = new Set<string>();
  let changed = false;
  const out = units.map((unit) => {
    const uid = typeof unit?.uid === "string" ? unit.uid.trim() : "";
    if (uid && uid.length <= 64 && !seen.has(uid)) {
      seen.add(uid);
      return unit;
    }
    changed = true;
    const fresh = newUnitUid();
    seen.add(fresh);
    return { ...unit, uid: fresh };
  });
  return changed ? out : units;
}

/** Corpo de requisição com blocos (`units`) normalizado, antes da validação. Qualquer outra forma passa intacta. */
export function normalizeBodyUnitUids<T>(body: T): T {
  if (!body || typeof body !== "object" || !Array.isArray((body as { units?: unknown }).units)) return body;
  const units = (body as unknown as { units: unknown[] }).units;
  if (!units.every((u) => u && typeof u === "object")) return body;
  return { ...body, units: withUnitUids(units as { uid?: string | null }[]) };
}
