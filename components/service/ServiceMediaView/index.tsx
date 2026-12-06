"use client";

import { entryTasks, withTasks } from "@/lib/media-tasks";
import UnitTypeLabel, { TYPE_LABEL_PULL, TypeColumnProvider } from "@/components/service/ServicePlanEditor/UnitTypeLabel";
import ItemLink from "@/components/service/ItemLink";
import { useViewer } from "@/components/auth/ViewerProvider";
import { formatTime, useServiceTimeline } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";
import { formatDuration } from "@/components/service/ServicePlanEditor/UnitRowContent";
import { useUnitTypes } from "@/components/service/ServicePlanEditor/UnitTypesProvider";
import { summarizeUnit, type AvisosMeta } from "@/components/service/ServicePlanEditor/unitSummary";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TogglePill } from "@/components/ui/toggle-pill";
import { ClientService } from "@/prisma/models";
import type { MediaEntry } from "@/schemas/service-media";
import { avisoKey, orphanKeys } from "@/lib/media-keys";
import type { AvisosState } from "@/lib/avisos-merge";
import { Check, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSWRConfig } from "swr";
import AvisosEditDrawer from "./AvisosEditDrawer";
import { planLabels } from "./planLabels";
import CrewModal from "./CrewModal";
import MediaEntryCard from "./MediaEntryCard";
import MediaEntryForm from "./MediaEntryForm";
import { useServiceMedia } from "./useServiceMedia";

const avisoItems = (unit: { metadata?: unknown }) =>
  ((unit.metadata as AvisosMeta | null)?.items ?? []).filter((i) => i.text.trim());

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
  const unitTypes = useUnitTypes();
  const canEdit = viewer.canEditServiceMedia;
  const { data, functions, people, isLoading, save } = useServiceMedia(service?.slug ?? null, !!service);
  const timings = useServiceTimeline(service ?? ({ plan: null, date: new Date() } as ClientService));
  // Funções marcadas no filtro (várias); vazio = tudo. O filtro esconde só as notas de outras funções: a programação fica.
  const [filter, setFilter] = useState<number[]>([]);
  const [form, setForm] = useState<FormState>(null);
  const [avisosEdit, setAvisosEdit] = useState<string | null>(null);
  const { mutate: mutateKey } = useSWRConfig();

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
    // Atualiza de onde cada ação veio (para itens e avisos que ainda existem); os que já saíram do Roteiro
    // mantêm o que foi guardado antes.
    const current = planLabels(service?.plan, unitTypes.label);
    const labels = { ...data.labels };
    for (const key of Object.keys(entries)) if (current[key]) labels[key] = current[key];
    void save({ ...data, entries, labels });
  }

  const crewOf = (functionId: number) =>
    data.crew
      .filter((m) => m.functionId === functionId)
      .map((m) => ({
        userId: m.userId,
        name: (m.userId && people[m.userId]?.name) || m.name,
        image: (m.userId && people[m.userId]?.image) || null,
      }));

  /**
   * Move uma ação entre as visíveis (com filtro de função, só parte delas aparece): ela vai para logo antes da
   * visível que passa a vir depois dela, ou logo depois da última visível. As escondidas ficam onde estão.
   */
  function reorder(key: string, visibleIds: string[], from: number, to: number) {
    const movingId = visibleIds[from];
    const others = visibleIds.filter((id) => id !== movingId);
    if (!movingId || others.length === 0 || from === to) return;
    updateList(key, (list) => {
      const moving = list.find((e) => e.id === movingId);
      if (!moving) return list;
      const rest = list.filter((e) => e.id !== movingId);
      const beforeId = others[to];
      let at = beforeId
        ? rest.findIndex((e) => e.id === beforeId)
        : rest.findIndex((e) => e.id === others[others.length - 1]) + 1;
      if (at < 0) at = rest.length;
      rest.splice(at, 0, moving);
      return rest;
    });
  }

  /** Marca ou desmarca uma tarefa (ou a ação de só arquivo, sem `taskId`). */
  function toggleDone(key: string, entryId: string, taskId?: string) {
    updateList(key, (l) =>
      l.map((e) => {
        if (e.id !== entryId) return e;
        if (!taskId) return { ...e, done: !e.done };
        return withTasks(e, entryTasks(e).map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)));
      })
    );
  }

  /**
   * Cartões da Mídia de uma chave (item do roteiro ou aviso), já filtrados pelas funções marcadas, numa lista que
   * se reordena arrastando o cartão. Devolve um array vazio quando não há cartões.
   */
  function renderCards(key: string, { readOnly = false }: { readOnly?: boolean } = {}) {
    const visible = (data?.entries[key] ?? []).filter(matches);
    if (visible.length === 0) return [];
    const ids = visible.map((e) => e.id);
    const kind = `media-${key}`;
    return [
      <div key={kind} data-sort-list={kind} className="flex flex-col gap-2">
        {visible.map((entry, index) => (
          <MediaEntryCard
            key={entry.id}
            entry={entry}
            fn={fnById.get(entry.functionId)}
            functions={functions}
            crew={crewOf(entry.functionId)}
            onChangeFunction={(functionId) =>
              updateList(key, (l) =>
                l.map((e) => {
                  if (e.id !== entry.id) return e;
                  if (fnById.get(functionId)?.usesColors) return { ...e, functionId };
                  // Função sem cores: as cores das tarefas saem.
                  return withTasks({ ...e, functionId }, entryTasks(e).map((t) => ({ ...t, colors: [] })));
                })
              )
            }
            canEdit={canEdit && !readOnly}
            onToggleDone={(taskId) => toggleDone(key, entry.id, taskId)}
            onEdit={() => setForm({ clientId: key, entry })}
            onRemove={() => updateList(key, (l) => l.filter((e) => e.id !== entry.id))}
            sort={
              visible.length > 1
                ? {
                    kind,
                    index,
                    count: visible.length,
                    onMove: (from, to) => reorder(key, ids, from, to),
                    onMoveBy: (delta) => reorder(key, ids, index, index + delta),
                  }
                : undefined
            }
          />
        ))}
      </div>,
    ];
  }

  /** Grava os avisos de um item no culto (o servidor mescla por id) e atualiza a tela. */
  async function saveAvisos(unitClientId: string, base: AvisosState, next: AvisosState): Promise<boolean> {
    const res = await fetch(`/api/services/${service!.slug}/avisos`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unitClientId, base, next }),
    });
    if (!res.ok) {
      toast.error(
        res.status === 409
          ? "O roteiro mudou ao mesmo tempo. Atualizei; tente salvar de novo."
          : "Não foi possível salvar os avisos."
      );
      await mutateKey(`/api/services/${service!.slug}`);
      return false;
    }
    const { conflicts } = (await res.json()) as { conflicts: string[] };
    await mutateKey(`/api/services/${service!.slug}`);
    if (conflicts.length > 0) {
      toast.info("Alguns avisos também foram alterados por outra pessoa; valeu a versão mais recente.");
    }
    return true;
  }

  const orphans = orphanKeys(data.entries, service.plan);
  const avisosUnit = avisosEdit
    ? (service.plan?.sections ?? []).flatMap((sec) => sec.units ?? []).find((u) => u.clientId === avisosEdit)
    : undefined;

  return (
    <TypeColumnProvider sections={sections}>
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
              const config = unitTypes.config(unit.type);
              const Icon = config?.icon;
              const summary = summarizeUnit(unit, unitTypes.label(unit.type));
              const startTime = timings[si]?.units[ui]?.startTime;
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
                  {/* Nome do tipo, só do `lg` em diante, como no Roteiro */}
                  <UnitTypeLabel type={unit.type} className={`py-2.5 ${TYPE_LABEL_PULL.timeline}`} />
                  <div className="flex min-w-0 flex-1 flex-col gap-2 py-2.5 pb-3 pr-2">
                    {/* Quem faz e o link do vídeo, como o dirigente preencheu no Roteiro (a descrição não vem para a Mídia) */}
                    <div className="flex min-w-0 flex-col">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="break-words font-display text-base font-semibold leading-[22px] tracking-tight">
                          {summary.title ?? summary.placeholder}
                        </span>
                        {unit.type === "AVISOS" && canEdit && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 shrink-0 gap-1 px-2 text-muted-foreground"
                            aria-label="Editar avisos"
                            onClick={() => setAvisosEdit(unit.clientId)}
                          >
                            <Pencil aria-hidden="true" /> Editar
                          </Button>
                        )}
                      </div>
                      {summary.subtitle && (
                        <span className="break-words text-sm leading-5 text-muted-foreground">{summary.subtitle}</span>
                      )}
                      {/* Link ou arquivo do vídeo, como quem montou o roteiro deixou */}
                      {summary.link && <ItemLink value={summary.link} interactive />}
                    </div>
                    {unit.type === "AVISOS" && avisoItems(unit).length > 0 && (
                      <ol aria-label="Avisos" className="flex flex-col gap-3 border-l border-muted-foreground/40 pl-3">
                        {avisoItems(unit).map((aviso, n) => {
                          const key = avisoKey(unit.clientId, aviso.id);
                          const all = data.entries[key] ?? [];
                          const allDone = all.length > 0 && all.every((e) => e.done);
                          const cards = renderCards(key);
                          // Abaixo do aviso (e dos cartões dele), igual ao botão do item: `outline` pequeno, "+ Ação"
                          const add = canEdit && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="self-start"
                              aria-label={`Nova ação no aviso ${n + 1}`}
                              onClick={() => setForm({ clientId: key })}
                            >
                              <Plus aria-hidden="true" /> Ação
                            </Button>
                          );
                          return (
                            <li key={aviso.id} className="flex flex-col gap-2">
                              <div className="flex items-start gap-2">
                                <span className="grid h-5 w-5 shrink-0 place-items-center text-sm leading-5 tabular-nums text-muted-foreground">
                                  {allDone ? <Check className="size-4 text-success-text" aria-label="Tudo feito" /> : n + 1}
                                </span>
                                <span className="min-w-0 flex-1 break-words text-sm leading-5 text-foreground">{aviso.text}</span>
                              </div>
                              {(cards.length > 0 || add) && (
                                <div className="flex flex-col gap-2 pl-7">
                                  {cards}
                                  {add}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                    {renderCards(unit.clientId)}
                    {canEdit && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="self-start"
                        aria-label={`Nova ação em ${summary.title ?? summary.placeholder}`}
                        onClick={() => setForm({ clientId: unit.clientId })}
                      >
                        <Plus aria-hidden="true" /> Ação
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      {orphans.length > 0 && (
        <section aria-label="Removidos do Roteiro" className="mb-4 flex flex-col gap-3">
          <h2 className="border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Removidos do Roteiro
          </h2>
          <p className="text-sm leading-5 text-muted-foreground">
            Estes itens ou avisos saíram do Roteiro, mas as ações não foram apagadas. Se voltarem, as ações voltam junto.
          </p>
          {orphans.map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="min-w-0 break-words text-sm text-muted-foreground">
                  {key.includes("#") ? "Aviso removido" : "Item removido"}
                  {!data.labels[key] && " (origem não registrada: ação criada antes do registro)"}
                  {data.labels[key]?.aviso || data.labels[key]?.title ? ": " : ""}
                  {data.labels[key] && (
                    <span className="font-medium text-foreground">
                      &ldquo;{key.includes("#") ? data.labels[key].aviso || data.labels[key].title : data.labels[key].title}&rdquo;
                    </span>
                  )}
                  {key.includes("#") && data.labels[key]?.aviso && data.labels[key].title && <> · em {data.labels[key].title}</>}
                </span>
                {canEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-muted-foreground"
                    onClick={() => updateList(key, () => [])}
                  >
                    Descartar
                  </Button>
                )}
              </div>
              {renderCards(key, { readOnly: true })}
            </div>
          ))}
        </section>
      )}

      {avisosUnit && (
        <AvisosEditDrawer
          key={avisosUnit.clientId}
          open
          onOpenChange={(open) => !open && setAvisosEdit(null)}
          unit={avisosUnit}
          onSave={(base, next) => saveAvisos(avisosUnit.clientId, base, next)}
          noteCount={(key) => data.entries[key]?.length ?? 0}
        />
      )}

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
          onSubmit={({ functionId, file, tasks }) => {
            const editing = form.entry;
            updateList(form.clientId, (list) =>
              editing
                ? list.map((e) => (e.id === editing.id ? withTasks({ ...e, functionId, file }, tasks) : e))
                : [
                    ...list,
                    withTasks({ id: crypto.randomUUID(), functionId, file, text: "", colors: [], done: false }, tasks),
                  ]
            );
          }}
        />
      )}
    </div>
    </TypeColumnProvider>
  );
}
