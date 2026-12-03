"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TogglePill } from "@/components/ui/toggle-pill";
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
  const [functionId, setFunctionId] = useState<number | null>(entry?.functionId ?? functions[0]?.id ?? null);
  const [text, setText] = useState(entry?.text ?? "");
  const [file, setFile] = useState(entry?.file ?? "");
  const [colors, setColors] = useState<MediaEntry["colors"]>(entry?.colors ?? []);
  const fn = functions.find((f) => f.id === functionId);
  const canSubmit = functionId !== null && (text.trim().length > 0 || file.trim().length > 0);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || functionId === null) return;
    onSubmit({ functionId, text: text.trim(), file: file.trim(), colors: fn?.usesColors ? colors : [] });
    onOpenChange(false);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={entry ? "Editar ação" : "Nova ação"}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6">
        <div className="flex flex-col gap-1.5">
          <Label id="media-function">Função</Label>
          <div role="radiogroup" aria-labelledby="media-function" className="flex flex-wrap gap-1.5">
            {functions.map((f) => (
              <TogglePill key={f.id} role="radio" pressed={functionId === f.id} color={f.color} onClick={() => setFunctionId(f.id)}>
                {f.name}
              </TogglePill>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="media-text">O que fazer</Label>
          <Input
            id="media-text"
            className="h-11"
            value={text}
            maxLength={500}
            autoFocus
            placeholder="Ex.: subir o playback"
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="media-file">Arquivo (opcional)</Label>
          <Input
            id="media-file"
            className="h-11"
            value={file}
            maxLength={200}
            placeholder="Ex.: slide-retiro.png"
            onChange={(e) => setFile(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Só o nome: o arquivo em si não é guardado aqui.</p>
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
          <Button type="submit" disabled={!canSubmit}>Salvar</Button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
