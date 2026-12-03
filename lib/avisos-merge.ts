/**
 * Mescla por id das edições de avisos feitas em dois lugares ao mesmo tempo (Roteiro e Mídia).
 *
 * Quem edita parte de uma versão `base` (o que viu ao abrir) e chega a `next`. O servidor pode já ter uma
 * versão `current` mais nova (outra pessoa salvou no meio). Em vez de trocar a lista, aplica por cima da
 * `current` só o que quem edita mudou. Assim o aviso que outra pessoa acabou de adicionar permanece, e um aviso
 * só some se ninguém o tocou desde `base`.
 *
 * Quando os dois lados mexeram no mesmo aviso, vale a versão do servidor (`current`) e o id entra em `conflicts`
 * para a pessoa ser avisada.
 */
export type AvisoItem = { id: string; text: string };

export type AvisosState = { items: AvisoItem[]; durationMin: number | null };

export type AvisosMerge = { merged: AvisosState; conflicts: string[] };

export function mergeAvisos(base: AvisosState, next: AvisosState, current: AvisosState): AvisosMerge {
  const baseById = new Map(base.items.map((i) => [i.id, i]));
  const curById = new Map(current.items.map((i) => [i.id, i]));
  const conflicts = new Set<string>();

  const merged: AvisoItem[] = [];
  const placed = new Set<string>();

  for (const item of next.items) {
    const b = baseById.get(item.id);
    const c = curById.get(item.id);
    const editedHere = !!b && b.text !== item.text;

    if (!b) {
      // Aviso novo de quem edita: entra como está.
      merged.push(item);
    } else if (!c) {
      // Outra pessoa removeu: sai, a não ser que quem edita tenha mudado o texto (aí fica, e avisa).
      if (editedHere) {
        merged.push(item);
        conflicts.add(item.id);
      }
    } else {
      const editedThere = c.text !== b.text;
      if (editedHere && editedThere && c.text !== item.text) conflicts.add(item.id);
      merged.push({ id: item.id, text: editedThere ? c.text : item.text });
    }
    placed.add(item.id);
  }

  // Removidos por quem edita: só saem se o servidor ainda os tem como estavam em `base`.
  for (const b of base.items) {
    if (placed.has(b.id)) continue;
    const c = curById.get(b.id);
    if (c && c.text !== b.text) {
      merged.push(c); // alguém editou enquanto esta pessoa removia: preserva
      conflicts.add(b.id);
    }
  }

  // Adicionados por outra pessoa no meio: ficam, no fim.
  for (const c of current.items) {
    if (!baseById.has(c.id) && !placed.has(c.id)) merged.push(c);
  }

  const durationMin = next.durationMin !== base.durationMin ? next.durationMin : current.durationMin;
  return { merged: { items: merged, durationMin }, conflicts: [...conflicts] };
}
