"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { MediaNotesProvider } from "@/components/service/ServicePlanEditor/mediaNotes";
import { AvisosUnitForm } from "@/components/service/ServicePlanEditor/ServiceItemForms";
import type { AvisosMeta } from "@/components/service/ServicePlanEditor/unitSummary";
import { Button } from "@/components/ui/button";
import type { AvisosState } from "@/lib/avisos-merge";
import type { ClientServiceUnit } from "@/prisma/models";
import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unit: ClientServiceUnit;
  /** Grava (mescla no servidor). Devolve true se deu certo: aí a gaveta fecha. */
  onSave: (base: AvisosState, next: AvisosState) => Promise<boolean>;
  /** Notas da Mídia de uma chave (item ou aviso): a remoção de um aviso com notas pede confirmação. */
  noteCount: (key: string) => number;
};

const stateOf = (unit: Pick<ClientServiceUnit, "metadata" | "durationMin">): AvisosState => ({
  items: (unit.metadata as AvisosMeta | null)?.items ?? [],
  durationMin: unit.durationMin ?? null,
});

/**
 * Editar os avisos de um item pela aba Mídia, com o mesmo formulário do Roteiro (reordenar, adicionar, remover,
 * duração). No Roteiro o formulário grava ao vivo no rascunho; aqui as mudanças ficam na gaveta e só vão para o
 * culto ao clicar em Salvar. O servidor mescla por id com o que outra pessoa tenha mudado nesse meio-tempo.
 */
export default function AvisosEditDrawer({ open, onOpenChange, unit, onSave, noteCount }: Props) {
  // O que a pessoa viu ao abrir: a base da mescla.
  const [base] = useState<AvisosState>(() => stateOf(unit));
  const pending = useRef<AvisosState | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);

  async function handleDone() {
    // O formulário avisa `onUpdate` (com tudo o que digitou) e depois `onDone`.
    const next = pending.current;
    if (!next || JSON.stringify(next) === JSON.stringify(base)) return onOpenChange(false);
    setSaving(true);
    const ok = await onSave(base, next);
    setSaving(false);
    if (ok) onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title="Editar avisos">
      <MediaNotesProvider value={{ count: noteCount }}>
      <div ref={wrapRef} className="flex min-h-0 flex-1 flex-col">
        <AvisosUnitForm
          unit={unit}
          isNew={false}
          onUpdate={(changes) => {
            pending.current = stateOf({
              metadata: (changes.metadata ?? unit.metadata) as ClientServiceUnit["metadata"],
              durationMin: changes.durationMin === undefined ? unit.durationMin : changes.durationMin,
            });
          }}
          onDiscard={() => {}}
          onDone={handleDone}
        />
      </div>
      </MediaNotesProvider>
      <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
          Cancelar
        </Button>
        <Button type="button" disabled={saving} onClick={() => wrapRef.current?.querySelector("form")?.requestSubmit()}>
          {saving && <Loader2 className="animate-spin" aria-hidden="true" />} Salvar
        </Button>
      </div>
    </ResponsiveModal>
  );
}
