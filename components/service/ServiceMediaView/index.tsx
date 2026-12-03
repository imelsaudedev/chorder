"use client";

import { useViewer } from "@/components/auth/ViewerProvider";
import { formatTime, useServiceTimeline } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";
import { UNIT_CONFIG, ServiceUnitTypeValue } from "@/components/service/ServicePlanEditor/unitConfig";
import { summarizeUnit } from "@/components/service/ServicePlanEditor/unitSummary";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TogglePill } from "@/components/ui/toggle-pill";
import { ClientService } from "@/prisma/models";
import type { MediaEntry } from "@/schemas/service-media";
import { Plus } from "lucide-react";
import { useState } from "react";
import CrewModal from "./CrewModal";
import MediaEntryCard from "./MediaEntryCard";
import MediaEntryForm from "./MediaEntryForm";
import { useServiceMedia } from "./useServiceMedia";

type FormState = { clientId: string; entry?: MediaEntry } | null;

/** Aba "Mídia": as notas e arquivos da equipe de mídia, item a item do roteiro. */
type Props = {
  service: ClientService | null | undefined;
  /** A janela da equipe do dia é aberta pelo botão ao lado das abas (no ClientPage). */
  crewOpen?: boolean;
  onCrewOpenChange?: (open: boolean) => void;
};

export default function ServiceMediaView({ service, crewOpen = false, onCrewOpenChange }: Props) {
  const viewer = useViewer();
  const canEdit = viewer.canEditServiceMedia;
  const { data, functions, isLoading, save } = useServiceMedia(service?.slug ?? null, !!service);
  const timings = useServiceTimeline(service ?? ({ plan: null, date: new Date() } as ClientService));
  // Funções marcadas no filtro (várias); vazio = tudo. O filtro esconde só as notas de outras funções: a programação fica.
  const [filter, setFilter] = useState<number[]>([]);
  const [form, setForm] = useState<FormState>(null);

  if (!service || isLoading || !data) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  const sections = service.plan?.sections ?? [];
  const fnById = new Map(functions.map((f) => [f.id, f]));
  const matches = (e: MediaEntry) => filter.length === 0 || filter.includes(e.functionId);

  function updateList(clientId: string, mutate: (list: MediaEntry[]) => MediaEntry[]) {
    if (!data) return;
    const list = mutate(data.entries[clientId] ?? []);
    const entries = { ...data.entries };
    if (list.length > 0) entries[clientId] = list;
    else delete entries[clientId];
    void save({ ...data, entries });
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Filtro por função: várias podem estar marcadas; uma linha só, rola de lado no celular */}
      <div role="group" aria-label="Filtrar por função" className="-mx-page flex gap-1.5 overflow-x-auto px-page no-scrollbar">
        {functions.map((f) => (
          <TogglePill
            key={f.id}
            pressed={filter.includes(f.id)}
            color={f.color}
            onClick={() => setFilter((prev) => (prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]))}
          >
            {f.name}
          </TogglePill>
        ))}
      </div>

      {sections.map((section, si) => {
        const units = section.units ?? [];
        if (units.length === 0) return null;
        return (
          <section key={section.id} aria-label={section.label || "Seção"} className="flex flex-col gap-3">
            <h2 className="border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {section.label || "Seção"}
            </h2>
            {units.map((unit) => {
              const ui = units.indexOf(unit);
              const config = UNIT_CONFIG[unit.type as ServiceUnitTypeValue];
              const Icon = config?.icon;
              const summary = summarizeUnit(unit, config?.label ?? unit.type);
              const startTime = timings[si]?.units[ui]?.startTime;
              const entries = (data.entries[unit.clientId] ?? []).filter(matches);
              return (
                <div key={unit.clientId} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-12 shrink-0 font-display text-base font-semibold tabular-nums text-muted-foreground">
                      {startTime ? formatTime(startTime) : ""}
                    </span>
                    {Icon && <Icon aria-hidden="true" className={`size-5 shrink-0 ${config?.color ?? ""}`} />}
                    <span className="min-w-0 flex-1 break-words font-display text-base font-semibold leading-[22px]">
                      {summary.title ?? summary.placeholder}
                    </span>
                  </div>
                  {(canEdit || entries.length > 0) && (
                    // Alinhado ao título (horário 48px + 8 + ícone 20 + 8), não ao ícone; cartões em toda a largura
                    <div className="flex flex-col gap-1.5 pl-[84px]">
                      {entries.map((entry) => (
                        <MediaEntryCard
                          key={entry.id}
                          entry={entry}
                          fn={fnById.get(entry.functionId)}
                          functions={functions}
                          onChangeFunction={(functionId) =>
                            updateList(unit.clientId, (l) =>
                              l.map((e) =>
                                e.id === entry.id
                                  ? { ...e, functionId, colors: fnById.get(functionId)?.usesColors ? e.colors : [] }
                                  : e
                              )
                            )
                          }
                          canEdit={canEdit}
                          onToggleDone={() =>
                            updateList(unit.clientId, (l) => l.map((e) => (e.id === entry.id ? { ...e, done: !e.done } : e)))
                          }
                          onEdit={() => setForm({ clientId: unit.clientId, entry })}
                          onRemove={() => updateList(unit.clientId, (l) => l.filter((e) => e.id !== entry.id))}
                        />
                      ))}
                      {canEdit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="self-start"
                          onClick={() => setForm({ clientId: unit.clientId })}
                        >
                          <Plus aria-hidden="true" /> Adicionar
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      <CrewModal
        open={crewOpen}
        onOpenChange={(open) => onCrewOpenChange?.(open)}
        functions={functions}
        crew={data.crew}
        canEdit={canEdit}
        onChange={(crew) => void save({ ...data, crew })}
      />

      {form && (
        <MediaEntryForm
          key={form.entry?.id ?? "new"}
          open
          onOpenChange={(open) => !open && setForm(null)}
          functions={functions}
          entry={form.entry}
          onSubmit={(values) => {
            const editing = form.entry;
            updateList(form.clientId, (list) =>
              editing
                ? list.map((e) => (e.id === editing.id ? { ...e, ...values } : e))
                : [...list, { ...values, id: crypto.randomUUID(), done: false }]
            );
          }}
        />
      )}
    </div>
  );
}
