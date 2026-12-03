"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TogglePill } from "@/components/ui/toggle-pill";
import { MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import { cn } from "@/lib/utils";
import type { MediaEntry } from "@/schemas/service-media";
import type { MediaFunctionItem } from "./useServiceMedia";

export type MediaEntryDraft = {
  functionId: number | null;
  text: string;
  file: string;
  colors: MediaEntry["colors"];
};

type Props = {
  functions: MediaFunctionItem[];
  value: MediaEntryDraft;
  onChange: (next: MediaEntryDraft) => void;
  /** Para os ids dos campos não colidirem quando houver mais de um formulário na tela. */
  idPrefix?: string;
  autoFocus?: boolean;
};

/**
 * Os campos de uma ação da Mídia (função, o que fazer, arquivo opcional e cores): iguais na gaveta da aba Mídia e
 * no editor de modelos, que guarda a ação pré-salva.
 */
export default function MediaEntryFields({ functions, value, onChange, idPrefix = "media", autoFocus = false }: Props) {
  const fn = functions.find((f) => f.id === value.functionId);
  const set = (patch: Partial<MediaEntryDraft>) => onChange({ ...value, ...patch });

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label id={`${idPrefix}-function`}>Função</Label>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-function`} className="flex flex-wrap gap-1.5">
          {functions.map((f) => (
            <TogglePill key={f.id} role="radio" pressed={value.functionId === f.id} color={f.color} onClick={() => set({ functionId: f.id })}>
              {f.name}
            </TogglePill>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-text`}>O que fazer</Label>
        <Input
          id={`${idPrefix}-text`}
          className="h-11"
          value={value.text}
          maxLength={500}
          autoFocus={autoFocus}
          placeholder="Ex.: subir o playback"
          onChange={(e) => set({ text: e.target.value })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-file`}>Arquivo (opcional)</Label>
        <Input
          id={`${idPrefix}-file`}
          className="h-11"
          value={value.file}
          maxLength={200}
          placeholder="Ex.: slide-retiro.png"
          onChange={(e) => set({ file: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">Só o nome: o arquivo em si não é guardado aqui.</p>
      </div>

      {fn?.usesColors && (
        <div className="flex flex-col gap-1.5">
          <Label id={`${idPrefix}-colors`}>Cores</Label>
          <div role="group" aria-labelledby={`${idPrefix}-colors`} className="flex flex-wrap gap-2">
            {MEDIA_LIGHT_COLORS.map((c) => {
              const on = value.colors.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={c.label}
                  title={c.label}
                  onClick={() => set({ colors: on ? value.colors.filter((x) => x !== c.id) : [...value.colors, c.id] })}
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
    </>
  );
}

/** Pode salvar? Precisa de função e de texto ou arquivo. */
export const canSaveDraft = (d: MediaEntryDraft) =>
  d.functionId !== null && (d.text.trim().length > 0 || d.file.trim().length > 0);
