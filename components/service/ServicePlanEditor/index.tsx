"use client";

import { imagesOf } from "@/lib/service-leaders";
import { useUnitTypes } from "./UnitTypesProvider";
import { ServiceSaveError, useDeleteService } from "@/app/api/api-client";
import ConfirmDiscardDialog from "@/components/common/ConfirmDiscardDialog";
import FormFooter from "@/components/common/FormFooter";
import ServicePlanDrawer, { ServicePlanConfig } from "@/components/service/ServicePlanDrawer";
import { Button } from "@/components/ui/button";
import { friendlySaveError } from "@/lib/friendly-save-error";
import { serviceProfile } from "@/lib/service-profile";
import { ClientService, ServiceStatus } from "@/prisma/models";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useServiceMedia } from "@/components/service/ServiceMediaView/useServiceMedia";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MediaNotesProvider, notesInUnit, notesLabel } from "./mediaNotes";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useSWRConfig } from "swr";
import { DrawerState, findUnitByClientId, usePlanEditor } from "./hooks/usePlanEditor";
import DraftRecoveryDialog from "./DraftRecoveryDialog";
import { usePlanDraft } from "./hooks/usePlanDraft";
import ServiceItemDrawer from "./ServiceItemDrawer";
import { ServiceProfileProvider } from "./ServiceProfileContext";
import ServiceItemPanel from "./ServiceItemPanel";
import SongFlow from "./SongFlow";
import { UnitFormHandle } from "./ServiceItemForms";
import ServicePlanHeader from "./ServicePlanHeader";
import ServiceTimeline from "./ServiceTimeline";

// Altura do cabeçalho encolhido e folga (px). A lista só faz o cabeçalho encolher se sobrar mais
// rolagem do que a altura que ele libera; senão ele voltaria a abrir e ficaria piscando.
const COMPACT_HEADER_HEIGHT = 56;
const COMPACT_HEADER_SLACK = 24;

type ServicePlanEditorProps = {
  service: ClientService;
  onSaved?: (service: ClientService) => void;
};

export default function ServicePlanEditor({ service, onSaved }: ServicePlanEditorProps) {
  const t = useTranslations("Messages");
  const tService = useTranslations("Service");
  const router = useRouter();
  const viewUrl = service.slug ? `/services/${service.slug}` : "/services";

  const editor = usePlanEditor(service);
  const unitTypes = useUnitTypes();
  const draft = usePlanDraft(service, editor.service, editor.isDirty);
  const { mutate } = useSWRConfig();
  const { deleteService, isMutating: isDeleting } = useDeleteService(service.id ?? 0);

  async function handleDelete() {
    try {
      await deleteService();
      draft.clear();
      await mutate("/api/services?view=list");
      router.replace("/services");
    } catch {
      toast.error("Não foi possível apagar a liturgia.", { description: "Tente novamente em instantes." });
    }
  }
  const [metaDrawerOpen, setMetaDrawerOpen] = useState(false);
  // Filtros por tag do seletor de músicas: duram enquanto o editor está aberto,
  // para adicionar várias músicas seguidas do mesmo tipo sem refazer o filtro.
  const [songTagIds, setSongTagIds] = useState<number[]>([]);

  // Painel de edição sempre visível só faz sentido com espaço de sobra pra
  // duas colunas — mais largo que o limite que ResponsiveModal usa (640px)
  // pra decidir "isso é celular ou não".
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const sections = editor.service.plan?.sections ?? [];

  // Notas da Mídia (leitura aberta a quem vê a liturgia): avisam antes de remover o que a Mídia já preencheu.
  const media = useServiceMedia(service.slug ?? null, !!service.id && service.scope !== "PERSONAL");
  const noteCount = (key: string) => media.data?.entries[key]?.length ?? 0;
  const [removal, setRemoval] = useState<{ notes: number; what: string; run: () => void } | null>(null);
  function askRemoveUnit(sectionIndex: number, unitIndex: number) {
    const unit = sections[sectionIndex]?.units?.[unitIndex];
    const notes = unit ? notesInUnit(unit, noteCount) : 0;
    if (notes === 0) return editor.removeUnit(sectionIndex, unitIndex);
    setRemoval({ notes, what: "item", run: () => editor.removeUnit(sectionIndex, unitIndex) });
  }
  function askRemoveSection(sectionIndex: number) {
    const notes = (sections[sectionIndex]?.units ?? []).reduce((sum, u) => sum + notesInUnit(u, noteCount), 0);
    if (notes === 0) return editor.removeSection(sectionIndex);
    setRemoval({ notes, what: "bloco", run: () => editor.removeSection(sectionIndex) });
  }
  const editingUnit =
    editor.drawer.type === "edit-unit" ? findUnitByClientId(sections, editor.drawer.clientId) : null;

  // No desktop, tanto os formulários quanto o fluxo de música abrem no painel
  // ao lado da timeline; no celular tudo continua no drawer.
  const isAddingSong = editor.drawer.type === "add-song";
  const showDockedPanel = isDesktop && (!!editingUnit || isAddingSong);
  const isNewUnit = editor.drawer.type === "edit-unit" && !!editor.drawer.isNew;

  // Diferente do drawer (modal, cobre a tela — só existe um jeito real de
  // "sair" dele), o painel fixo deixa a timeline clicável o tempo todo, então
  // dá pra trocar de item sem passar por um fechamento explícito. Antes de
  // abrir qualquer coisa diferente do que já está aberto no painel, checa se
  // o item atual é novo e ainda está em branco — se for, descarta.
  // O cabeçalho encolhe quando a lista é rolada. Histerese (encolhe depois de 40px,
  // só volta perto do topo) evita pisca-pisca no limite, e só encolhe se ainda
  // sobrar rolagem depois de a lista ganhar a altura que o cabeçalho libera.
  const [compactHeader, setCompactHeader] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const top = el.scrollTop;
    const overflow = el.scrollHeight - el.clientHeight;
    // Medida aberto; com o cabeçalho já encolhido este valor não é usado.
    const released = (headerRef.current?.offsetHeight ?? 0) - COMPACT_HEADER_HEIGHT;
    setCompactHeader((compact) => (compact ? top > 8 : top > 40 && overflow > released + COMPACT_HEADER_SLACK));
  }

  const panelRef = useRef<UnitFormHandle>(null);
  function openDrawer(next: DrawerState) {
    const currentClientId = editor.drawer.type === "edit-unit" ? editor.drawer.clientId : null;
    const nextClientId = next.type === "edit-unit" ? next.clientId : null;
    if (currentClientId && currentClientId !== nextClientId) {
      panelRef.current?.discardIfBlank();
    }
    editor.setDrawer(next);
  }

  const profile = serviceProfile(editor.service.scope);
  const isPersonal = editor.service.scope === "PERSONAL";
  const isNewOrDraft = !isPersonal && (!editor.service.id || editor.service.status === "DRAFT");
  const canPublishDraft = !editor.service.id || editor.service.canPublish !== false;
  const hasSections = (editor.service.plan?.sections?.length ?? 0) > 0;

  async function handleSave(targetStatus?: ServiceStatus) {
    try {
      const saved = await editor.save(targetStatus ? { status: targetStatus } : undefined);
      draft.clear();
      if (targetStatus === "DRAFT") {
        toast.success(tService("draftSavedToast"));
      } else if (targetStatus === "PUBLISHED" && editor.service.status === "DRAFT") {
        toast.success(tService("draftPublishedToast"));
      } else if (profile.toastOnSave) {
        toast.success(tService("savedToast"));
      }
      if (onSaved) onSaved(saved);
    } catch (err) {
      if (err instanceof ServiceSaveError && err.status === 409) {
        toast.error("Este culto foi atualizado por outra pessoa enquanto você editava.", {
          action: {
            label: "Recarregar",
            onClick: () => window.location.reload(),
          },
        });
        return;
      }
      const friendly =
        err instanceof ServiceSaveError && err.status === 400
          ? friendlySaveError(err.message, editor.service, unitTypes.label)
          : null;
      toast.error("Não foi possível salvar o culto.", {
        description: friendly ?? "Tente novamente em instantes.",
      });
    }
  }

  function handleMetaSave(config: ServicePlanConfig) {
    editor.updateServiceMeta({
      title: config.title,
      worshipLeader: config.worshipLeader,
      leaders: config.leaders,
      // quem já estava salvo mantém a foto; quem acabou de ser escolhido a ganha ao salvar
      leaderPeople: config.leaders.map((l) => ({
        userId: l.userId,
        name: l.name,
        image: editor.service.leaderPeople?.find((p) => p.userId && p.userId === l.userId)?.image ?? null,
      })),
      date: config.date,
    });
    if (config.templateSections) {
      editor.loadTemplate(config.templateSections);
    }
  }

  // Com três botões no celular, "Cancelar" fica sem borda, à esquerda: cabe em 320px.
  const cancelClass =
    isNewOrDraft && canPublishDraft
      ? "max-sm:mr-auto max-sm:border-transparent max-sm:px-1 max-[359px]:px-0! max-sm:text-muted-foreground max-sm:shadow-none"
      : undefined;

  return (
    <ServiceProfileProvider value={profile}>
    <MediaNotesProvider value={{ count: noteCount }}>
    <div className="flex flex-col h-dvh">
      {/* Header — read-only, click to edit */}
      <div ref={headerRef} className="shrink-0">
        <ServicePlanHeader
          service={editor.service}
          onEdit={() => setMetaDrawerOpen(true)}
          compact={compactHeader}
        />
      </div>

      {/* Timeline (rola) + painel de edição ao lado, quando visível. O painel fica
          fora da área que rola: a altura dele é a da própria faixa entre o
          cabeçalho e o rodapé, então nunca passa por baixo do rodapé. */}
      <div className="flex min-h-0 flex-1 bg-muted/10">
        <div
          className="min-w-0 flex-1 overflow-y-auto px-page"
          onScroll={handleScroll}
        >
          <ServiceTimeline
            service={editor.service}
            activeClientId={editingUnit?.unit.clientId}
            onAddSection={editor.addSection}
            onUpdateSection={editor.updateSection}
            onRemoveSection={askRemoveSection}
            onMoveSection={editor.moveSection}
            onAddUnit={editor.addUnit}
            onUpdateUnit={editor.updateUnit}
            onRemoveUnit={askRemoveUnit}
            onMoveUnit={editor.moveUnit}
            onOpenDrawer={openDrawer}
          />
        </div>

        {showDockedPanel && (
          <aside className="flex shrink-0 py-4 pr-[var(--page-x)]">
            {editor.drawer.type === "add-song" && (
              <SongFlow
                key={`add-${editor.drawer.sectionIndex}-${editor.drawer.index ?? "fim"}`}
                tagIds={songTagIds}
                onTagIdsChange={setSongTagIds}
                onAdd={(unit) => {
                  if (editor.drawer.type === "add-song") {
                    editor.addUnit(editor.drawer.sectionIndex, unit, editor.drawer.index);
                  }
                }}
                onUpdate={() => {}}
                onClose={() => openDrawer({ type: "closed" })}
              />
            )}

            {editingUnit && editingUnit.unit.type === "SONG" && (
              <SongFlow
                key={editingUnit.unit.clientId}
                tagIds={songTagIds}
                onTagIdsChange={setSongTagIds}
                unit={editingUnit.unit}
                onAdd={() => {}}
                onUpdate={(changes) => editor.updateUnit(editingUnit.sectionIndex, editingUnit.unitIndex, changes)}
                onClose={() => openDrawer({ type: "closed" })}
              />
            )}

            {editingUnit && editingUnit.unit.type !== "SONG" && (
              <ServiceItemPanel
                ref={panelRef}
                key={editingUnit.unit.clientId}
                unit={editingUnit.unit}
                isNew={isNewUnit}
                onUpdate={(changes) => editor.updateUnit(editingUnit.sectionIndex, editingUnit.unitIndex, changes)}
                onDiscard={() => editor.removeUnit(editingUnit.sectionIndex, editingUnit.unitIndex)}
                onClose={() => openDrawer({ type: "closed" })}
              />
            )}
          </aside>
        )}
      </div>

      <FormFooter
        className="px-page max-[359px]:px-3 sm:px-page lg:px-page"
        disabled={
          !hasSections ||
          (isNewOrDraft && canPublishDraft
            ? !editor.service.id && !editor.isDirty
            : !editor.isDirty)
        }
        loading={editor.isSaving}
        label={
          isNewOrDraft
            ? canPublishDraft
              ? tService("publishService")
              : tService("saveDraft")
            : t("saveService")
        }
        onSave={() =>
          handleSave(
            isNewOrDraft
              ? canPublishDraft
                ? "PUBLISHED"
                : "DRAFT"
              : undefined
          )
        }
        secondaryAction={
          isNewOrDraft && canPublishDraft ? (
            <Button
              type="button"
              variant="outline"
              className="max-sm:px-3"
              disabled={editor.isSaving || !hasSections || (!editor.isDirty && !!editor.service.id)}
              onClick={() => handleSave("DRAFT")}
            >
              {tService("saveDraft")}
            </Button>
          ) : undefined
        }
        cancelButton={
          editor.isDirty ? (
            <ConfirmDiscardDialog
              onDiscard={() => {
                draft.clear();
                router.push(viewUrl);
              }}
            >
              <Button type="button" variant="outline" className={cancelClass}>{t("cancel")}</Button>
            </ConfirmDiscardDialog>
          ) : (
            <Button type="button" variant="outline" className={cancelClass} onClick={() => router.push(viewUrl)}>
              {t("cancel")}
            </Button>
          )
        }
      />

      {/* Item drawer — usado sempre no mobile; no desktop, só pra Música e
          pra "adicionar seção" (o painel cobre os outros tipos) */}
      <ServiceItemDrawer
        drawerState={showDockedPanel ? { type: "closed" } : editor.drawer}
        songTagIds={songTagIds}
        onSongTagIdsChange={setSongTagIds}
        sections={sections}
        onClose={() => openDrawer({ type: "closed" })}
        onAddUnit={editor.addUnit}
        onUpdateUnit={editor.updateUnit}
        onRemoveUnit={askRemoveUnit}
      />

      <DraftRecoveryDialog
        draft={draft.pending}
        conflict={draft.conflict}
        onDiscard={draft.clear}
        onRestore={() => {
          if (draft.pending) {
            // Mantém identidade e updatedAt do servidor atual: assim, ao salvar,
            // o rascunho vira a versão vigente em vez de dar conflito.
            editor.restore({
              ...draft.pending.service,
              id: service.id,
              slug: service.slug,
              updatedAt: service.updatedAt,
            });
          }
          draft.dismiss();
        }}
      />

      {/* Meta drawer */}
      <ServicePlanDrawer
        open={metaDrawerOpen}
        onOpenChange={setMetaDrawerOpen}
        isNew={false}
        isPersonal={isPersonal}
        defaultValues={{
          title: editor.service.title ?? "",
          worshipLeader: editor.service.worshipLeader,
          leaders: editor.service.leaders,
          leaderImages: imagesOf(editor.service.leaderPeople),
          date: new Date(editor.service.date),
        }}
        onSave={handleMetaSave}
        onDelete={service.id && service.canDelete !== false ? handleDelete : undefined}
        deleting={isDeleting}
      />
    </div>

    <AlertDialog open={removal !== null} onOpenChange={(open) => !open && setRemoval(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remover {removal?.what} com ações da Mídia?</AlertDialogTitle>
          <AlertDialogDescription>
            Este {removal?.what} tem {removal ? notesLabel(removal.notes) : ""}. As ações não são apagadas: ficam em
            &ldquo;Removidos do Roteiro&rdquo; na aba Mídia, para a equipe decidir o que fazer com elas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              removal?.run();
              setRemoval(null);
            }}
          >
            Remover
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </MediaNotesProvider>
    </ServiceProfileProvider>
  );
}
