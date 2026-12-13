"use client";

import PeopleField from "@/components/service/PeopleField";
import type { ServiceLeaderEntry } from "@/lib/service-leaders";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MEDIA_COLOR_NAMES, MEDIA_FUNCTION_PALETTE } from "@/lib/media-palette";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { useState } from "react";

export type MediaFunctionRow = {
  id: number;
  name: string;
  color: string;
  usesColors: boolean;
  order: number;
  preferred: { userId: string | null; name: string; image?: string | null }[];
};
export type FunctionFormValues = { name: string; color: string; usesColors: boolean; preferred: ServiceLeaderEntry[] };

type Props = {
  fn: MediaFunctionRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Devolve uma mensagem de erro, ou null se salvou. */
  onSave: (values: FunctionFormValues) => Promise<string | null>;
};

/** Editar uma função da mídia: nome, cor (paleta fixa) e se usa o seletor de cores. */
export default function FunctionDialog({ fn, open, onOpenChange, onSave }: Props) {
  const [values, setValues] = useState<FunctionFormValues>({
    name: fn.name,
    color: fn.color,
    usesColors: fn.usesColors,
    preferred: fn.preferred.map((p) => ({ userId: p.userId, name: p.name })),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) return;
    setSaving(true);
    setError(null);
    const message = await onSave({ ...values, name: values.name.trim() });
    setSaving(false);
    if (message) setError(message);
    else onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Editar função</DialogTitle>
            <DialogDescription>Como a função aparece nas ações da mídia.</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="fn-name">Nome</Label>
            <Input id="fn-name" value={values.name} maxLength={40} autoFocus onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} />
          </div>

          <div className="space-y-1.5">
            <Label id="fn-color-label">Cor</Label>
            <div role="radiogroup" aria-labelledby="fn-color-label" className="flex gap-2">
              {MEDIA_FUNCTION_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  role="radio"
                  aria-checked={values.color === hex}
                  aria-label={MEDIA_COLOR_NAMES[hex]}
                  onClick={() => setValues((v) => ({ ...v, color: hex }))}
                  style={{ backgroundColor: hex }}
                  className={cn(
                    "size-8 rounded-full ring-offset-2 ring-offset-background transition",
                    values.color === hex ? "ring-2 ring-foreground" : "hover:ring-2 hover:ring-border"
                  )}
                />
              ))}
              <input
                type="color"
                aria-label="Outra cor"
                value={values.color}
                onChange={(e) => setValues((v) => ({ ...v, color: e.target.value }))}
                className={cn(
                  "size-8 cursor-pointer rounded-full border bg-transparent p-0.5",
                  (MEDIA_FUNCTION_PALETTE as readonly string[]).includes(values.color) ? "" : "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                )}
              />
            </div>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <Label htmlFor="fn-uses-colors">Usa cores</Label>
              <p className="text-xs text-muted-foreground">Mostra as bolinhas de cor ao criar a ação (ex.: Luzes).</p>
            </div>
            <Switch id="fn-uses-colors" checked={values.usesColors} onCheckedChange={(checked) => setValues((v) => ({ ...v, usesColors: checked }))} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fn-preferred">Pessoas preferenciais</Label>
            <PeopleField
              id="fn-preferred"
              kind="media"
              size="lg"
              placeholder="Adicionar pessoa"
              value={values.preferred}
              images={Object.fromEntries(fn.preferred.filter((p) => p.userId).map((p) => [p.userId!, p.image ?? null]))}
              onChange={(preferred) => setValues((v) => ({ ...v, preferred }))}
            />
            <p className="text-xs text-muted-foreground">Aparecem primeiro ao escolher a equipe do dia; qualquer outra pessoa continua disponível.</p>
          </div>

          {error && <p role="alert" className="text-sm text-danger-text">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || !values.name.trim()}>
              {saving && <Loader2 className="size-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
