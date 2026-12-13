"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { LayoutPanelTop } from "lucide-react";
import { useId, useState } from "react";
import { isDefaultMediaLayout, type MediaLayout } from "./mediaLayout";

type Props = {
  layout: MediaLayout;
  onChange: (patch: Partial<MediaLayout> | null) => void;
};

/**
 * Botão "Layout" da aba Mídia, ao lado do "Equipe": opções soltas do que aparece na aba (só neste aparelho).
 * Balão a partir de 640px; no celular, gaveta. Um ponto azul no botão avisa quando algo difere do padrão.
 */
export default function MediaLayoutButton({ layout, onChange }: Props) {
  const isDesktop = useMediaQuery("(min-width: 640px)");
  const [open, setOpen] = useState(false);
  const changed = !isDefaultMediaLayout(layout);

  const trigger = (
    <Button
      type="button"
      variant="soft"
      aria-label={changed ? "Layout (alterado)" : "Layout"}
      className="relative max-sm:size-9 max-sm:px-0"
      onClick={isDesktop ? undefined : () => setOpen(true)}
    >
      <LayoutPanelTop aria-hidden="true" />
      <span className="max-sm:sr-only">Layout</span>
      {changed && (
        <span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full border border-background bg-secondary" />
      )}
    </Button>
  );

  const content = <LayoutOptions layout={layout} onChange={onChange} />;

  if (!isDesktop) {
    return (
      <>
        {trigger}
        <ResponsiveModal open={open} onOpenChange={setOpen} title="Layout da Mídia">
          <div className="px-4 pb-6">{content}</div>
        </ResponsiveModal>
      </>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <div className="border-b px-4 py-3 text-sm font-semibold">Layout da Mídia</div>
        <div className="px-4 py-3">{content}</div>
      </PopoverContent>
    </Popover>
  );
}

function LayoutOptions({ layout, onChange }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <Group title="Roteiro">
        {/* Os nomes dos tipos só aparecem a partir de 1024px: abaixo disso a opção não faz nada e some */}
        <Toggle label="Nomes dos tipos" checked={layout.typeLabels} onChange={(v) => onChange({ typeLabels: v })} className="max-lg:hidden" />
        <Toggle label="Horário e duração" checked={layout.times} onChange={(v) => onChange({ times: v })} />
        <Toggle label="Quem faz" checked={layout.people} onChange={(v) => onChange({ people: v })} />
      </Group>
      <Group title="Tarefas">
        <Toggle label="Caixas de seleção" checked={layout.checkboxes} onChange={(v) => onChange({ checkboxes: v })} />
      </Group>
      {/* No celular os cartões já ficam numa coluna */}
      <Group title="Cartões" className="max-sm:hidden">
        <ToggleGroup
          type="single"
          value={layout.columns}
          onValueChange={(v) => v && onChange({ columns: v as MediaLayout["columns"] })}
          aria-label="Colunas de cartões"
        >
          <ToggleGroupItem value="auto" className="px-3">
            Automático
          </ToggleGroupItem>
          <ToggleGroupItem value="one" className="px-3">
            Uma coluna
          </ToggleGroupItem>
        </ToggleGroup>
      </Group>
      {!isDefaultMediaLayout(layout) && (
        <Button type="button" variant="ghost" size="sm" className="self-start px-2 text-muted-foreground" onClick={() => onChange(null)}>
          Restaurar padrão
        </Button>
      )}
    </div>
  );
}

function Group({ title, className = "", children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`flex flex-col gap-1 ${className}`}>
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  className = "",
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`flex min-h-9 items-center justify-between gap-3 ${className}`}>
      <label htmlFor={id} className="cursor-pointer text-sm leading-5 text-foreground">
        {label}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
