"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { formatTime } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";
import { DurationField } from "@/components/service/ServicePlanEditor/ServiceItemForms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TimeRange } from "@/lib/media-extras";
import type { MediaOnlyItem } from "@/schemas/service-media";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";

/** Duração em minutos a partir do campo (vazio = sem duração). */
const parse = (v: string) => {
  const n = parseFloat(v.replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.min(n, 600);
};

/**
 * Um item do pré-culto ou do pós-culto (só da Mídia): título e duração. O horário vem do culto e dos outros itens
 * (`mediaOnlyRanges`): a gaveta mostra o intervalo enquanto se edita. Remover apaga o item e as ações dele (com
 * Desfazer na aba).
 */
export default function MediaExtraDrawer({
  open,
  onOpenChange,
  kind,
  item,
  rangeFor,
  onSave,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "pre" | "pos";
  /** O item em edição; null = novo. */
  item: MediaOnlyItem | null;
  /** Intervalo do item com esta duração, contando os outros itens (null: o culto não tem horário). */
  rangeFor: (durationMin: number | null) => TimeRange | null;
  onSave: (values: { title: string; durationMin: number | null }) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const section = kind === "pre" ? "Pré-culto" : "Pós-culto";
  const [title, setTitle] = useState(item?.title ?? "");
  const [value, setValue] = useState(item?.durationMin != null ? String(item.durationMin) : "");
  const minutes = parse(value);
  const range = rangeFor(minutes);
  const when = !range
    ? "O culto ainda não tem horário: a duração aparece sem horário."
    : minutes
      ? `Das ${formatTime(range.start)} às ${formatTime(range.end)}.`
      : `Às ${formatTime(range.start)}.`;
  const hint =
    kind === "pre"
      ? "Os itens do pré-culto vêm em sequência; o último termina quando o culto começa."
      : "Os itens do pós-culto vêm em sequência; o primeiro começa no término previsto do culto.";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave({ title: title.trim(), durationMin: minutes });
    onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={item ? `Editar item do ${section.toLowerCase()}` : `Novo item do ${section.toLowerCase()}`}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6">
        <p className="text-sm text-muted-foreground">Só na aba Mídia: não aparece no Roteiro.</p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-title`}>Título</Label>
          <Input
            id={`${id}-title`}
            className="h-11"
            value={title}
            maxLength={120}
            autoFocus
            placeholder={`Ex.: ${kind === "pre" ? "Passagem de som" : "Desligar o equipamento"}`}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <DurationField value={value} onChange={setValue} />
          <p role="status" className="text-sm text-foreground">
            {when}
          </p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {item && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                onRemove();
                onOpenChange(false);
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" /> Remover item
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">{item ? "Salvar" : "Adicionar"}</Button>
          </div>
        </div>
      </form>
    </ResponsiveModal>
  );
}
