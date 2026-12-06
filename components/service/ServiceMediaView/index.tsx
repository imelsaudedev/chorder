"use client";

import { entryTasks, mergeByFunction, moveItem, withTasks } from "@/lib/media-tasks";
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
import type { MediaEntry, MediaTask } from "@/schemas/service-media";
import { avisoKey, MEDIA_POS_KEY, MEDIA_PRE_KEY, orphanKeys } from "@/lib/media-keys";
import type { AvisosState } from "@/lib/avisos-merge";
import { Check, MonitorPlay, Pencil, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useSWRConfig } from "swr";
import AvisosEditDrawer from "./AvisosEditDrawer";
import { planLabels } from "./planLabels";
import CrewModal from "./CrewModal";
import MediaEntryCard from "./MediaEntryCard";
import MediaEntryForm from "./MediaEntryForm";
import MediaExtraDrawer from "./MediaExtraDrawer";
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
  // Sempre o dado e a gravação mais recentes: o "Desfazer" roda segundos depois, quando a tela já pode ter mudado.
  const latest = useRef({ data, save });
  latest.current = { data, save };
  const timings = useServiceTimeline(service ?? ({ plan: null, date: new Date() } as ClientService));
  // Início e término previsto do culto: de onde saem os horários do pré e do pós-culto.
  const cultoStart = timings[0]?.startTime ?? null;
  const cultoEnd = timings[timings.length - 1]?.endTime ?? null;
  // Funções marcadas no filtro (várias); vazio = tudo. O filtro esconde só as notas de outras funções: a programação fica.
  const [filter, setFilter] = useState<number[]>([]);
  const [form, setForm] = useState<FormState>(null);
  const [avisosEdit, setAvisosEdit] = useState<string | null>(null);
  const [extraEdit, setExtraEdit] = useState<{ key: string; isNew: boolean } | null>(null);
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
    const { data: base, save: persist } = latest.current;
    if (!base) return;
    // Um cartão por função no item: o dado antigo (várias ações da mesma função) se junta aqui, na primeira gravação.
    const list = mergeByFunction(mutate(mergeByFunction(base.entries[clientId] ?? [])));
    const entries = { ...base.entries };
    if (list.length > 0) entries[clientId] = list;
    else delete entries[clientId];
    // Atualiza de onde cada ação veio (para itens e avisos que ainda existem); os que já saíram do Roteiro
    // mantêm o que foi guardado antes.
    const current = planLabels(service?.plan, unitTypes.label);
    const labels = { ...base.labels };
    for (const key of Object.keys(entries)) if (current[key]) labels[key] = current[key];
    void persist({ ...base, entries, labels });
  }

  /**
   * Remove o cartão de uma função no item, com "Desfazer" por alguns segundos (no lugar de perguntar antes).
   * O desfazer devolve o cartão à posição em que estava; se nesse meio-tempo o item ganhou um cartão da mesma
   * função, as tarefas voltam para ele.
   */
  function removeCard(key: string, entry: MediaEntry) {
    const index = mergeByFunction(latest.current.data?.entries[key] ?? []).findIndex((e) => e.id === entry.id);
    updateList(key, (l) => l.filter((e) => e.id !== entry.id));
    const name = fnById.get(entry.functionId)?.name ?? "Ação";
    toast(`${name} removido deste item`, {
      duration: 8000,
      action: {
        label: "Desfazer",
        onClick: () =>
          updateList(key, (l) => {
            const same = l.find((e) => e.functionId === entry.functionId);
            if (same) return l.map((e) => (e === same ? withTasks(e, [...entryTasks(entry), ...entryTasks(e)]) : e));
            const next = [...l];
            next.splice(Math.min(Math.max(index, 0), next.length), 0, entry);
            return next;
          }),
      },
    });
  }

  const crewOf = (functionId: number) =>
    data.crew
      .filter((m) => m.functionId === functionId)
      .map((m) => ({
        userId: m.userId,
        name: (m.userId && people[m.userId]?.name) || m.name,
        image: (m.userId && people[m.userId]?.image) || null,
      }));

  /** Muda as tarefas de um cartão (ação) e grava. */
  function updateTasks(key: string, entryId: string, change: (tasks: MediaTask[]) => MediaTask[]) {
    updateList(key, (l) => l.map((e) => (e.id === entryId ? withTasks(e, change(entryTasks(e))) : e)));
  }

  /** A primeira função que o item ainda não tem (sugestão para a ação nova). */
  function firstFreeFunction(key: string): number | null {
    const used = new Set((data?.entries[key] ?? []).map((e) => e.functionId));
    return functions.find((f) => !used.has(f.id))?.id ?? functions[0]?.id ?? null;
  }

  /**
   * Move um cartão entre os visíveis (com filtro de função, só parte deles aparece): ele vai para logo antes do
   * visível que passa a vir depois dele, ou logo depois do último visível. Os escondidos ficam onde estão.
   */
  function reorder(key: string, visibleIds: string[], from: number, to: number) {
    const movingId = visibleIds[from];
    const others = visibleIds.filter((id) => id !== movingId);
    if (!movingId || others.length === 0 || from === to || to < 0 || to > others.length) return;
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

  /**
   * Cartões da Mídia de uma chave (item do roteiro ou aviso): um por função, lado a lado na ordem em que a equipe
   * os arrumou (novo entra no fim), numa grade que se reordena arrastando o cartão; já filtrados pelas funções
   * marcadas. Devolve um array vazio quando não há cartões.
   */
  function renderCards(key: string, { readOnly = false }: { readOnly?: boolean } = {}) {
    const visible = mergeByFunction(data?.entries[key] ?? []).filter(matches);
    if (visible.length === 0) return [];
    const ids = visible.map((e) => e.id);
    const kind = `media-cards-${key}`;
    return [
      // Colunas de largura igual, conforme o espaço dos cartões (não o da tela): 1, 2, 3 e no máximo 4. A mesma grade
      // em todos os itens, então os cartões ficam alinhados de um item para o outro.
      <div key={`cards-${key}`} className="@container">
        <div
          data-sort-list={kind}
          className="grid grid-cols-1 items-start gap-2 @[480px]:grid-cols-2 @[720px]:grid-cols-3 @[960px]:grid-cols-4"
        >
        {visible.map((entry, index) => (
          <div key={entry.id} className="min-w-0">
            <MediaEntryCard
              entry={entry}
              fn={fnById.get(entry.functionId)}
              crew={crewOf(entry.functionId)}
              canEdit={canEdit && !readOnly}
              onToggleTask={(taskId) => updateTasks(key, entry.id, (ts) => ts.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)))}
              onMoveTask={(from, to) => updateTasks(key, entry.id, (ts) => moveItem(ts, from, to))}
              onEdit={() => setForm({ clientId: key, entry })}
              onRemove={() => removeCard(key, entry)}
              sort={{
                kind,
                index,
                count: visible.length,
                onMove: (from, to) => reorder(key, ids, from, to),
                onMoveBy: (delta) => reorder(key, ids, index, index + delta),
              }}
            />
          </div>
        ))}
        </div>
      </div>,
    ];
  }

  /** Cria ou muda a duração do pré ou pós-culto. */
  function saveExtra(key: string, durationMin: number | null) {
    const { data: base, save: persist } = latest.current;
    if (!base) return;
    void persist({ ...base, extras: { ...base.extras, [key]: { durationMin } } });
  }

  /** Remove o pré ou pós-culto inteiro (configuração e ações), com Desfazer. */
  function removeExtra(key: string, title: string) {
    const { data: base, save: persist } = latest.current;
    if (!base) return;
    const prevExtra = base.extras?.[key];
    const prevEntries = base.entries[key];
    const extras = { ...base.extras };
    delete extras[key];
    const entries = { ...base.entries };
    delete entries[key];
    void persist({ ...base, entries, extras });
    toast(`${title} removido`, {
      duration: 8000,
      action: {
        label: "Desfazer",
        onClick: () => {
          const { data: now, save: persistNow } = latest.current;
          if (!now) return;
          void persistNow({
            ...now,
            entries: prevEntries ? { ...now.entries, [key]: prevEntries } : now.entries,
            extras: prevExtra ? { ...now.extras, [key]: prevExtra } : now.extras,
          });
        },
      },
    });
  }

  /**
   * Pré-culto e pós-culto: itens que só existem aqui, sem item no Roteiro (passagem de som, desligar o
   * equipamento...). Um divisor como o das seções do culto ("Pré-culto · só para a Mídia", com o Editar da
   * configuração) e uma linha da linha do tempo: o horário vem do culto e da duração (o pré-culto termina quando o
   * culto começa; o pós-culto começa no término previsto), o ícone da aba Mídia e "Mídia" em preto no lugar do
   * tipo, o título e as ações. Criar e configurar passam pela gaveta (`MediaExtraDrawer`); quem edita vê "Adicionar ..."
   * enquanto o item não existe.
   */
  function mediaOnlyItem(key: string, title: string) {
    const extra = data?.extras?.[key];
    const exists = !!extra || (data?.entries[key] ?? []).length > 0;
    if (!exists) {
      if (!canEdit) return null;
      return (
        <button
          type="button"
          onClick={() => setExtraEdit({ key, isNew: true })}
          className="mb-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-background text-sm font-medium text-secondary transition-colors hover:border-ring focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Plus className="size-4" aria-hidden="true" /> Adicionar {title.toLowerCase()}
        </button>
      );
    }
    const duration = extra?.durationMin ?? null;
    const start = key === MEDIA_PRE_KEY ? (cultoStart && duration ? new Date(cultoStart.getTime() - duration * 60_000) : null) : cultoEnd;
    return (
      <section aria-label={title} className="mb-4 flex flex-col">
        {/* Divisor como o das seções do culto, com "só para a Mídia" e o Editar (configuração) */}
        <div className="mb-1.5 flex min-h-8 items-center gap-2 border-b border-border pb-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {title} <span className="font-normal normal-case tracking-normal">· só para a Mídia</span>
          </h2>
          {canEdit && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto h-7 shrink-0 gap-1 px-2 text-muted-foreground"
              aria-label={`Configurar ${title}`}
              onClick={() => setExtraEdit({ key, isNew: false })}
            >
              <Pencil aria-hidden="true" /> Editar
            </Button>
          )}
        </div>
        <div className="flex">
          <span className="flex w-12 shrink-0 flex-col py-2.5">
            <span className="whitespace-nowrap font-display text-base font-semibold leading-[22px] tabular-nums tracking-tight text-muted-foreground">
              {start ? formatTime(start) : ""}
            </span>
            <span className="min-h-5 whitespace-nowrap text-sm leading-5 tabular-nums text-muted-foreground">
              {duration ? formatDuration(duration) : ""}
            </span>
          </span>
          {/* Ícone da aba Mídia, em preto, com o fio da linha do tempo descendo, como nos itens */}
          <span className="flex w-10 shrink-0 flex-col items-center" aria-hidden="true">
            <span className="h-[7px] w-px shrink-0" />
            <span className="grid size-7 shrink-0 place-items-center text-foreground">
              <MonitorPlay className="size-5" />
            </span>
            <span className="w-px flex-1 bg-muted-foreground/40" />
          </span>
          <UnitTypeLabel label="Mídia" colorClass="text-foreground" className={`py-2.5 ${TYPE_LABEL_PULL.timeline}`} />
          <div className="flex min-w-0 flex-1 flex-col gap-2 py-2.5 pb-3 pr-2">
            <span className="break-words font-display text-base font-semibold leading-[22px] tracking-tight">{title}</span>
            {renderCards(key)}
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                aria-label={`Nova ação em ${title}`}
                onClick={() => setForm({ clientId: key })}
              >
                <Plus aria-hidden="true" /> Ação
              </Button>
            )}
          </div>
        </div>
      </section>
    );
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
  const hasExtras = [MEDIA_PRE_KEY, MEDIA_POS_KEY].some((k) => !!data.extras?.[k] || (data.entries[k] ?? []).length > 0);
  const avisosUnit = avisosEdit
    ? (service.plan?.sections ?? []).flatMap((sec) => sec.units ?? []).find((u) => u.clientId === avisosEdit)
    : undefined;

  return (
    <TypeColumnProvider sections={sections} extraLabels={hasExtras ? ["Mídia"] : []}>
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

      {mediaOnlyItem(MEDIA_PRE_KEY, "Pré-culto")}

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

      {mediaOnlyItem(MEDIA_POS_KEY, "Pós-culto")}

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

      {extraEdit && (
        <MediaExtraDrawer
          key={extraEdit.key}
          open
          onOpenChange={(open) => !open && setExtraEdit(null)}
          kind={extraEdit.key === MEDIA_PRE_KEY ? "pre" : "pos"}
          title={extraEdit.key === MEDIA_PRE_KEY ? "Pré-culto" : "Pós-culto"}
          isNew={extraEdit.isNew}
          durationMin={data.extras?.[extraEdit.key]?.durationMin ?? null}
          cultoStart={cultoStart}
          cultoEnd={cultoEnd}
          onSave={(minutes) => saveExtra(extraEdit.key, minutes)}
          onRemove={() => removeExtra(extraEdit.key, extraEdit.key === MEDIA_PRE_KEY ? "Pré-culto" : "Pós-culto")}
        />
      )}

      {form && (
        <MediaEntryForm
          key={form.entry?.id ?? "new"}
          open
          onOpenChange={(open) => !open && setForm(null)}
          functions={functions}
          entry={form.entry}
          defaultFunctionId={form.entry ? undefined : firstFreeFunction(form.clientId)}
          functionsInItem={(data.entries[form.clientId] ?? []).filter((e) => e.id !== form.entry?.id).map((e) => e.functionId)}
          onSubmit={({ functionId, tasks }) => {
            const editing = form.entry;
            updateList(form.clientId, (list) => {
              if (editing) return list.map((e) => (e.id === editing.id ? withTasks({ ...e, functionId }, tasks) : e));
              // Nova ação numa função que o item já tem: as tarefas entram no cartão dela.
              const same = list.find((e) => e.functionId === functionId);
              if (same) return list.map((e) => (e === same ? withTasks(e, [...entryTasks(e), ...tasks]) : e));
              const blank = { id: crypto.randomUUID(), functionId, text: "", file: "", colors: [], done: false };
              return [...list, withTasks(blank, tasks)];
            });
          }}
        />
      )}
    </div>
    </TypeColumnProvider>
  );
}
