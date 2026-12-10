import { useCallback, useEffect, useMemo, useState } from "react";
import { readStorage, writeStorage } from "./useLocalStorageState";

type UnitLike = { uid?: string | null };

/** O que identifica o bloco no armazenamento: o uid (estável entre salvamentos); sem uid (dado antigo), a posição. */
export const collapseKeyOf = (unit: UnitLike | undefined, index: number) => unit?.uid || `#${index}`;

/** Lista antiga (posições) → identificadores dos blocos que estão nessas posições hoje. */
export function legacyPositionsToKeys(positions: unknown, units: UnitLike[]): string[] {
  if (!Array.isArray(positions)) return [];
  return positions
    .filter((p): p is number => Number.isInteger(p) && p >= 0 && p < units.length)
    .map((p) => collapseKeyOf(units[p], p));
}

/**
 * Blocos minimizados de uma cifra ("esse eu já sei tocar": só o cabeçalho fica). Guardado no aparelho, por
 * arranjo, pelo **uid do bloco** (`collapsed-units:v2:<arranjo>`): reorganizar ou editar a cifra não faz outro bloco
 * aparecer minimizado. A lista antiga, por posição (`collapsed-units:<arranjo>`), é convertida na primeira leitura
 * e fica guardada como estava (o código anterior, num rollback, continua lendo a dele). Vale na tela normal e no
 * Modo Palco. Para a tela, continua devolvendo posições (índice na lista de blocos).
 *
 * Começa vazio e só lê o armazenamento depois de montar: a tela do catálogo também renderiza no servidor, e ler
 * antes causaria divergência de hidratação.
 */
export function useCollapsedUnits(
  arrangementId: number | null | undefined,
  units: UnitLike[] | null | undefined
): [ReadonlySet<number>, (index: number) => void] {
  const id = arrangementId ?? "none";
  const key = `collapsed-units:v2:${id}`;
  const legacyKey = `collapsed-units:${id}`;
  const list = useMemo(() => units ?? [], [units]);
  const ready = list.length > 0;
  const [keys, setKeys] = useState<string[]>([]);

  useEffect(() => {
    if (!ready) return;
    const stored = readStorage<string[] | null>(key, null);
    if (Array.isArray(stored)) {
      setKeys(stored.filter((k) => typeof k === "string"));
      return;
    }
    const converted = legacyPositionsToKeys(readStorage<unknown>(legacyKey, []), list);
    setKeys(converted);
    if (converted.length > 0) writeStorage(key, converted);
    // Converte uma vez por arranjo, com os blocos que houver na primeira leitura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, legacyKey, ready]);

  const collapsed = useMemo(() => {
    const set = new Set(keys);
    const out = new Set<number>();
    list.forEach((unit, index) => {
      if (set.has(collapseKeyOf(unit, index))) out.add(index);
    });
    return out;
  }, [keys, list]);

  const toggle = useCallback(
    (index: number) => {
      const k = collapseKeyOf(list[index], index);
      const next = keys.includes(k) ? keys.filter((value) => value !== k) : [...keys, k];
      setKeys(next);
      writeStorage(key, next);
    },
    [keys, key, list]
  );
  return [collapsed, toggle];
}
