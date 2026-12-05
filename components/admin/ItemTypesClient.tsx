"use client";

import { UNIT_CONFIG, type ServiceUnitTypeValue } from "@/components/service/ServicePlanEditor/unitConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deriveItemTypeColors, hueSwatch } from "@/lib/item-type-colors";
import { DEFAULT_ITEM_TYPE_SETTINGS, type ItemTypeSettings } from "@/lib/item-type-settings";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

// Admin → Tipos de item: nome, tom da cor e ordem de cada tipo. Não cria nem remove
// tipos. Só o tom é escolhido; claro e escuro saem das regras da paleta
// (lib/item-type-colors.ts), então o contraste nunca quebra. Tudo fica pendente até
// "Salvar", que grava a lista inteira de uma vez.

type Item = { type: ServiceUnitTypeValue; label: string; hue: number };

const toItems = (s: ItemTypeSettings): Item[] => s.order.map((t) => ({ type: t, label: s.labels[t], hue: s.hues[t] }));
// Calculado no uso, não ao carregar o arquivo: nada roda na importação.
const defaultItems = () => toItems(DEFAULT_ITEM_TYPE_SETTINGS);
const same = (a: Item[], b: Item[]) => JSON.stringify(a) === JSON.stringify(b);
const fmt = (n: number) => n.toFixed(1).replace(".", ",");

// Trilho do seletor de tom: o círculo de cores, de 0° a 360°.
const HUE_TRACK = `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => hueSwatch(i * 30)).join(", ")})`;

export default function ItemTypesClient({ initial }: { initial: ItemTypeSettings }) {
  const router = useRouter();
  const [saved, setSaved] = useState(() => toItems(initial));
  const [items, setItems] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = !same(items, saved);
  const emptyLabel = items.some((i) => !i.label.trim());

  function update(type: ServiceUnitTypeValue, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.type === type ? { ...i, ...patch } : i)));
  }

  function move(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[index], next[to]] = [next[to], next[index]];
    setItems(next);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/item-types", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: items.map((i) => ({ ...i, label: i.label.trim() })) }),
    });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error ?? "Não foi possível salvar.");
      return;
    }
    const next = toItems((await res.json()) as ItemTypeSettings);
    setSaved(next);
    setItems(next);
    toast.success("Tipos de item salvos");
    // Layout e listas passam a usar os nomes, cores e ordem novos.
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Nome, cor e ordem dos tipos de item do roteiro. A ordem é a do botão &ldquo;Adicionar item&rdquo;. A cor é
        escolhida pelo tom; as versões para o tema claro e o escuro são calculadas para o ícone sempre ficar legível.
      </p>

      <ul className="divide-y rounded-lg border bg-card">
        {items.map((item, index) => (
          <TypeRow
            key={item.type}
            item={item}
            index={index}
            count={items.length}
            onChange={(patch) => update(item.type, patch)}
            onMove={(delta) => move(index, delta)}
          />
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={!dirty || busy || emptyLabel} onClick={save}>
          {busy ? "Salvando…" : "Salvar"}
        </Button>
        <Button type="button" variant="ghost" disabled={!dirty || busy} onClick={() => setItems(saved)}>
          Descartar alterações
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="sm:ml-auto"
          disabled={busy || same(items, defaultItems())}
          onClick={() => setItems(defaultItems())}
        >
          <RotateCcw className="size-4" /> Restaurar todos os padrões
        </Button>
      </div>
      {dirty && !error && <p className="text-sm text-muted-foreground">Há alterações não salvas.</p>}
      {emptyLabel && <p className="text-sm text-warning-text">Todo tipo precisa de um nome.</p>}
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}

function TypeRow({
  item,
  index,
  count,
  onChange,
  onMove,
}: {
  item: Item;
  index: number;
  count: number;
  onChange: (patch: Partial<Item>) => void;
  onMove: (delta: -1 | 1) => void;
}) {
  const id = useId();
  const cfg = UNIT_CONFIG[item.type];
  const Icon = cfg.icon;
  const colors = deriveItemTypeColors(item.hue, cfg.colorStyle);
  const isDefault = item.label === cfg.label && (cfg.colorStyle === "neutro" || item.hue === cfg.hue);
  const name = item.label.trim() || cfg.label;

  return (
    <li className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3">
        <div className="flex flex-col">
          <Button type="button" variant="ghost" size="icon" className="h-8" aria-label={`Subir ${name}`} disabled={index === 0} onClick={() => onMove(-1)}>
            <ChevronUp className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-8" aria-label={`Descer ${name}`} disabled={index === count - 1} onClick={() => onMove(1)}>
            <ChevronDown className="size-4" />
          </Button>
        </div>
        {/* Prévia do ícone nos dois temas, com as cores calculadas */}
        <div className="flex gap-1" aria-hidden="true">
          <span className="grid size-10 place-items-center rounded-md border border-[#e4e7ec] bg-white" style={{ color: colors.light.hex }}>
            <Icon className="size-5" />
          </span>
          <span className="grid size-10 place-items-center rounded-md bg-[#111113]" style={{ color: colors.dark.hex }}>
            <Icon className="size-5" />
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:w-40 sm:flex-none">
          <label htmlFor={`${id}-label`} className="sr-only">
            Nome do tipo {cfg.label}
          </label>
          <Input
            id={`${id}-label`}
            value={item.label}
            maxLength={30}
            onChange={(e) => onChange({ label: e.target.value })}
            className="h-11"
            aria-invalid={!item.label.trim() || undefined}
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {cfg.colorStyle === "neutro" ? (
          <p className="text-sm text-muted-foreground">Neutro, sem cor: é o item genérico.</p>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <label htmlFor={`${id}-hue`} className="sr-only">
                Tom da cor de {name}
              </label>
              <input
                id={`${id}-hue`}
                type="range"
                min={0}
                max={359}
                step={1}
                value={item.hue}
                onChange={(e) => onChange({ hue: Number(e.target.value) })}
                aria-valuetext={`${item.hue} graus`}
                style={{ background: HUE_TRACK, ["--thumb" as string]: colors.light.hex }}
                className="h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[var(--thumb)] [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[var(--thumb)] [&::-webkit-slider-thumb]:shadow"
              />
              <span className="w-10 text-right text-sm tabular-nums text-muted-foreground">{item.hue}°</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Contraste {fmt(colors.light.contrast)}:1 no claro · {fmt(colors.dark.contrast)}:1 no escuro
              {cfg.colorStyle === "escuro" && " · versão escura de propósito"}
            </p>
          </>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start sm:self-center"
        disabled={isDefault}
        onClick={() => onChange({ label: cfg.label, hue: cfg.hue })}
        aria-label={`Restaurar o padrão de ${name}`}
      >
        <RotateCcw className="size-4" /> Padrão
      </Button>
    </li>
  );
}
