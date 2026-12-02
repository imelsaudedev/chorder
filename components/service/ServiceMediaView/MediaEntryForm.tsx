"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import { cn } from "@/lib/utils";
import type { MediaEntry } from "@/schemas/service-media";
import { useState } from "react";
import type { MediaFunctionItem } from "./useServiceMedia";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  functions: MediaFunctionItem[];
  /** Entrada em edição; ausente = adicionar. */
  entry?: MediaEntry;
  onSubmit: (entry: Omit<MediaEntry, "id" | "done">) => void;
};

/** Adicionar ou editar uma nota/arquivo da Mídia (gaveta no celular, painel à direita no desktop). */
export default function MediaEntryForm({ open, onOpenChange, functions, entry, onSubmit }: Props) {
  const [kind, setKind] = useState<MediaEntry["kind"]>(entry?.kind ?? "note");
  const [functionId, setFunctionId] = useState<number | null>(entry?.functionId ?? functions[0]?.id ?? null);
  const [text, setText] = useState(entry?.text ?? "");
  const [colors, setColors] = useState<MediaEntry["colors"]>(entry?.colors ?? []);
  const fn = functions.find((f) => f.id === functionId);
  const canSubmit = functionId !== null && text.trim().length > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || functionId === null) return;
    onSubmit({ kind, functionId, text: text.trim(), colors: fn?.usesColors ? colors : [] });
    onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={entry ? "Editar" : "Adicionar"}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6">
        <div className="flex flex-col gap-1.5">
          <Label id="media-kind">Tipo</Label>
          <ToggleGroup type="single" value={kind} aria-labelledby="media-kind" onValueChange={(v) => v && setKind(v as MediaEntry["kind"])}>
            <ToggleGroupItem value="note" className="h-9 px-4">Nota</ToggleGroupItem>
            <ToggleGroupItem value="file" className="h-9 px-4">Arquivo</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label id="media-function">Função</Label>
          <div role="radiogroup" aria-labelledby="media-function" className="flex flex-wrap gap-1.5">
            {functions.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={functionId === f.id}
                onClick={() => setFunctionId(f.id)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm transition-colors",
                  functionId === f.id ? "border-foreground bg-background font-medium" : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {f.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="media-text">{kind === "file" ? "Nome do arquivo" : "Nota"}</Label>
          <Input
            id="media-text"
            className="h-11"
            value={text}
            maxLength={500}
            autoFocus
            placeholder={kind === "file" ? "Ex.: slide-aviso-natal.png" : "O que a mídia precisa fazer"}
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        {fn?.usesColors && (
          <div className="flex flex-col gap-1.5">
            <Label id="media-colors">Cores</Label>
            <div role="group" aria-labelledby="media-colors" className="flex flex-wrap gap-2">
              {MEDIA_LIGHT_COLORS.map((c) => {
                const on = colors.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={c.label}
                    title={c.label}
                    onClick={() => setColors((prev) => (on ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
                    style={{ backgroundColor: c.hex }}
                    className={cn(
                      "size-8 rounded-full border border-foreground/20 ring-offset-2 ring-offset-background transition",
                      on && "ring-2 ring-foreground"
                    )}
                  />
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={!canSubmit}>{entry ? "Salvar" : "Adicionar"}</Button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
