"use client";

import { Button } from "@/components/ui/button";
import { colorLabel, MEDIA_LIGHT_COLORS } from "@/lib/media-palette";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useState } from "react";
import ColorDot from "./ColorDot";

/**
 * Seletor de cores de uma tarefa (funções que usam cores, ex.: Luzes). Fica dentro da gaveta, logo abaixo da
 * tarefa (nada de balão em portal: dentro das gavetas eles perdem os toques). No topo, as cores escolhidas (tocar
 * remove); embaixo, a grade das 16 cores com nome. "Meia/meia": tocar em duas cores seguidas cria uma bolinha
 * dividida.
 */
export default function ColorPicker({
  value,
  onChange,
  onClose,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  onClose: () => void;
}) {
  const [split, setSplit] = useState(false);
  const [first, setFirst] = useState<string | null>(null);

  function pick(id: string) {
    if (!split) {
      onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
      return;
    }
    if (!first) {
      setFirst(id);
      return;
    }
    if (first !== id) {
      const pair = `${first}/${id}`;
      if (!value.includes(pair)) onChange([...value, pair]);
    }
    setFirst(null);
    setSplit(false);
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle p-3">
      <div className="flex min-h-8 flex-wrap items-center gap-1.5">
        {value.length === 0 ? (
          <span className="text-sm text-muted-foreground">Nenhuma cor.</span>
        ) : (
          value.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange(value.filter((x) => x !== v))}
              aria-label={`Remover ${colorLabel(v)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background pl-1.5 pr-2 text-xs"
            >
              <ColorDot value={v} decorative className="size-5" />
              {colorLabel(v)}
              <X className="size-3 text-muted-foreground" aria-hidden="true" />
            </button>
          ))
        )}
      </div>

      <div role="group" aria-label="Cores" className="grid grid-cols-8 gap-2">
        {MEDIA_LIGHT_COLORS.map((c) => {
          const on = !split && value.includes(c.id);
          const isFirst = split && first === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={split ? isFirst : on}
              aria-label={c.label}
              title={c.label}
              onClick={() => pick(c.id)}
              style={{ backgroundColor: c.hex }}
              className={cn(
                "aspect-square w-full max-w-9 justify-self-center rounded-full border border-foreground/20 ring-offset-2 ring-offset-surface-subtle transition",
                (on || isFirst) && "ring-2 ring-foreground"
              )}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant={split ? "soft" : "outline"}
          size="sm"
          aria-pressed={split}
          onClick={() => {
            setSplit(!split);
            setFirst(null);
          }}
        >
          <span
            aria-hidden="true"
            className="size-4 rounded-full border border-foreground/20"
            style={{ background: "linear-gradient(90deg, #3b82f6 50%, #f59e0b 50%)" }}
          />
          Meia/meia
        </Button>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {split ? (first ? "Agora a segunda cor" : "Toque na primeira cor") : ""}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Pronto
        </Button>
      </div>
    </div>
  );
}
