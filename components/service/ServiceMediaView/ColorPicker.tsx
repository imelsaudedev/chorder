"use client";

import { Button } from "@/components/ui/button";
import { colorLabel, isVeryDark, MEDIA_PICKER_COLORS } from "@/lib/media-palette";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ColorDot from "./ColorDot";

/**
 * Seletor de cores de uma tarefa (funções que usam cores, ex.: Luzes). Fica dentro da gaveta, logo abaixo da
 * tarefa (nada de balão em portal: dentro das gavetas eles perdem os toques). No topo, as cores escolhidas (tocar
 * remove); embaixo, a grade das 15 cores com nome e, por último, a bolinha da **outra cor** (degradê, borda
 * pontilhada), que abre o seletor de cor do aparelho para uma cor livre. "Meia/meia": tocar em duas cores seguidas
 * (a outra cor vale também) cria uma bolinha dividida.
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

  // Outra cor: o seletor do aparelho. Entra quando ele fecha (`change`), não a cada arrasto dentro dele, senão uma
  // escolha viraria várias cores; o `onChange` do React dispara a cada arrasto num campo de cor.
  const customRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const el = customRef.current;
    if (!el) return;
    const onPicked = () => pickRef.current(el.value.toLowerCase());
    el.addEventListener("change", onPicked);
    return () => el.removeEventListener("change", onPicked);
  }, []);
  const customFirst = split && !!first?.startsWith("#");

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
        {MEDIA_PICKER_COLORS.map((c) => {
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
                isVeryDark(c.hex) && "dark:border-foreground/70",
                (on || isFirst) && "ring-2 ring-foreground"
              )}
            />
          );
        })}
        {/* Um <label> em volta do campo de cor: tocar abre o seletor do aparelho (também no iPhone) */}
        <label
          title="Outra cor"
          style={{
            background: "conic-gradient(#ef4444, #f97316, #facc15, #22c55e, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #ef4444)",
          }}
          className={cn(
            "aspect-square w-full max-w-9 cursor-pointer justify-self-center rounded-full border-2 border-dotted border-foreground/60 ring-offset-2 ring-offset-surface-subtle transition has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
            customFirst && "ring-2 ring-foreground"
          )}
        >
          <input ref={customRef} type="color" defaultValue="#3366ff" aria-label="Outra cor" className="sr-only" />
        </label>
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
