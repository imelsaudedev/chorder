"use client";

import { useViewer } from "@/components/auth/ViewerProvider";
import { formatTime, useServiceTimeline } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";
import { formatDuration } from "@/components/service/ServicePlanEditor/UnitRowContent";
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
  const { data, functions, people, isLoading, save } = useServiceMedia(service?.slug ?? null, !!service);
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
      {/* pt-2: o primeiro elemento fica a 32px das abas, como o título da primeira seção do Roteiro
          (pb-4 das abas + pt-2 do Main + 8px do cabeçalho de 32px com o texto centralizado) */}
      <div role="group" aria-label="Filtrar por função" className="-mx-page flex gap-1.5 overflow-x-auto px-page pt-2 no-scrollbar">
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
          <section key={section.id} aria-label={section.label || "Seção"} className="mb-4 flex flex-col">
            <h2 className="mb-1.5 border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {section.label || "Seção"}
            </h2>
            {units.map((unit, ui) => {
              const config = UNIT_CONFIG[unit.type as ServiceUnitTypeValue];
              const Icon = config?.icon;
              const summary = summarizeUnit(unit, config?.label ?? unit.type);
              const startTime = timings[si]?.units[ui]?.startTime;
              const entries = (data.entries[unit.clientId] ?? []).filter(matches);
              const isFirst = ui === 0;
              const isLast = ui === units.length - 1;
              // Mesma linha do tempo do Roteiro (`UnitRowContent`): horário | ícone com o fio | texto.
              // Os cartões e o botão ficam na coluna do texto, alinhados ao título.
              return (
                <div key={unit.clientId} className="flex">
                  <span className="flex w-12 shrink-0 flex-col py-2.5">
                    <span className="whitespace-nowrap font-display text-base font-semibold leading-[22px] tabular-nums tracking-tight text-muted-foreground">
                      {startTime ? formatTime(startTime) : ""}
                    </span>
                    <span className="min-h-5 whitespace-nowrap text-sm leading-5 tabular-nums text-muted-foreground">
                      {unit.durationMin ? formatDuration(unit.durationMin) : ""}
                    </span>
                  </span>
                  <span className="flex w-10 shrink-0 flex-col items-center" aria-hidden="true">
                    <span className={`h-[7px] w-px shrink-0 ${isFirst ? "" : "bg-muted-foreground/40"}`} />
                    <span className={`grid size-7 shrink-0 place-items-center ${config?.color ?? "text-muted-foreground"}`}>
                      {Icon && <Icon className="size-5" />}
                    </span>
                    <span className={`w-px flex-1 ${isLast ? "" : "bg-muted-foreground/40"}`} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 py-2.5 pb-3 pr-2">
                    {/* Quem faz, como o dirigente preencheu no Roteiro (a descrição não vem para a Mídia) */}
                    <div className="flex min-w-0 flex-col">
                      <span className="break-words font-display text-base font-semibold leading-[22px] tracking-tight">
                        {summary.title ?? summary.placeholder}
                      </span>
                      {summary.subtitle && (
                        <span className="break-words text-sm leading-5 text-muted-foreground">{summary.subtitle}</span>
                      )}
                    </div>
                    {entries.map((entry) => (
                      <MediaEntryCard
                        key={entry.id}
                        entry={entry}
                        fn={fnById.get(entry.functionId)}
                        functions={functions}
                        crew={data.crew
                          .filter((m) => m.functionId === entry.functionId)
                          .map((m) => ({
                            userId: m.userId,
                            name: (m.userId && people[m.userId]?.name) || m.name,
                            image: (m.userId && people[m.userId]?.image) || null,
                          }))}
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
