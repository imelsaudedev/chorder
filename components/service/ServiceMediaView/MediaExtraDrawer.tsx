"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { formatTime } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";
import { DurationField } from "@/components/service/ServicePlanEditor/ServiceItemForms";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { useState } from "react";

/** Duração em minutos a partir do campo (vazio = sem duração). */
const parse = (v: string) => {
  const n = parseFloat(v.replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.min(n, 600);
};

/**
 * Configuração do pré-culto ou do pós-culto (itens só da Mídia). O horário vem do culto: o pré-culto termina
 * quando o culto começa (a duração diz quanto antes começa); o pós-culto começa no término previsto (a duração
 * diz até quando vai). Criar passa por aqui; remover apaga o item e as ações dele (com Desfazer na aba).
 */
export default function MediaExtraDrawer({
  open,
  onOpenChange,
  kind,
  title,
  isNew,
  durationMin,
  cultoStart,
  cultoEnd,
  onSave,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "pre" | "pos";
  title: string;
  isNew: boolean;
  durationMin: number | null;
  cultoStart: Date | null;
  cultoEnd: Date | null;
  onSave: (durationMin: number | null) => void;
  onRemove: () => void;
}) {
  const [value, setValue] = useState(durationMin != null ? String(durationMin) : "");
  const minutes = parse(value);

  let when: string;
  if (kind === "pre") {
    when = !cultoStart
      ? "O culto ainda não tem horário de início."
      : minutes
        ? `Começa às ${formatTime(new Date(cultoStart.getTime() - minutes * 60_000))} (o culto começa às ${formatTime(cultoStart)}).`
        : `Termina quando o culto começa, às ${formatTime(cultoStart)}.`;
  } else {
    when = !cultoEnd
      ? "O culto ainda não tem horário de término."
      : minutes
        ? `Começa às ${formatTime(cultoEnd)}, no término previsto do culto, e vai até ${formatTime(new Date(cultoEnd.getTime() + minutes * 60_000))}.`
        : `Começa às ${formatTime(cultoEnd)}, no término previsto do culto.`;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave(minutes);
    onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={isNew ? `Adicionar ${title.toLowerCase()}` : title}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6">
        <p className="text-sm text-muted-foreground">
          Só na aba Mídia: não aparece no Roteiro. As ações entram pelo &ldquo;+ Ação&rdquo;, como nos outros itens.
        </p>
        <div className="flex flex-col gap-1.5">
          <DurationField value={value} onChange={setValue} />
          <p role="status" className="text-sm text-foreground">
            {when}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {!isNew && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                onRemove();
                onOpenChange(false);
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" /> Remover {title.toLowerCase()}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">{isNew ? "Adicionar" : "Salvar"}</Button>
          </div>
        </div>
      </form>
    </ResponsiveModal>
  );
}
