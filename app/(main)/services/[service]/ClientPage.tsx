"use client";

import { useFetchService } from "#api-client";
import Main from "@/components/common/Main";
import ServiceConfigProvider, {
  useServiceConfig,
} from "@/components/config/ServiceConfig";
import ServiceActionsBar from "@/components/service/ServiceActionsBar";
import ServiceHeader from "@/components/service/ServiceHeader";
import ServiceLiturgyView from "@/components/service/ServiceLiturgyView";
import ServiceMediaView from "@/components/service/ServiceMediaView";
import { useViewer } from "@/components/auth/ViewerProvider";
import ServiceView from "@/components/service/ServiceView";
import StageEntryButton from "@/components/service/StageMode/StageEntryButton";
import { pushStageModeEntry } from "@/components/service/StageMode/useStageModeHistory";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { readStorage, writeStorage } from "@/hooks/useLocalStorageState";
import { ListOrdered, Loader2, Lock, MonitorPlay, Music, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { isConversationKind, MEDIA_TASK, usableKinds } from "@/lib/conversation-kinds";
import LeaderAvatars from "@/components/service/LeaderAvatars";
import { useServiceMedia } from "@/components/service/ServiceMediaView/useServiceMedia";
import MediaLayoutButton from "@/components/service/ServiceMediaView/MediaLayoutButton";
import { useMediaLayout } from "@/components/service/ServiceMediaView/mediaLayout";
import { toast } from "sonner";
import ConversationsProvider, { useConversationsPanel } from "@/components/service/conversations/ConversationsProvider";
import ConversationsPanel from "@/components/service/conversations/ConversationsPanel";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useSWRConfig } from "swr";

type ServiceViewTab = "liturgia" | "midia" | "cifras";
const VIEW_STORAGE_KEY = "liturgia:visao";

type ClientPageProps = { serviceSlug: string; shareToken?: string | null };
export default function ClientPage({ serviceSlug, shareToken = null }: ClientPageProps) {
  const t = useTranslations("Service");
  const { mutate } = useSWRConfig();
  const { service } = useFetchService(serviceSlug, shareToken);
  const [publishing, setPublishing] = useState(false);
  // Começa em Liturgia (igual no servidor) e aplica a última visão do aparelho após montar.
  const [view, setView] = useState<ServiceViewTab>("liturgia");
  // A aba Mídia só aparece para Mídia e Admin, para dar uma camada a menos de informação a quem não a usa no dia a dia
  // (não é uma proibição: a leitura da camada segue aberta a quem vê a liturgia). Só existe em liturgia da igreja.
  const viewer = useViewer();
  const [crewOpen, setCrewOpen] = useState(false);
  // Layout da aba Mídia (botão "Layout"), guardado no aparelho
  const [mediaLayout, setMediaLayout] = useMediaLayout();
  const showMediaTab = viewer.canEditServiceMedia && service?.scope !== "PERSONAL";
  // Central de conversas (liturgia da igreja): tarefas da Mídia para Mídia e Admin, blocos da cifra também para o Louvor.
  const conversationKinds = useMemo(() => usableKinds(viewer.roles), [viewer.roles]);
  // A equipe do dia aparece no botão (fotos): é o mesmo dado da aba Mídia (o SWR divide a consulta).
  const media = useServiceMedia(service?.slug ?? null, showMediaTab && view === "midia");
  const crewPeople = [...new Map(media.data?.crew.map((m) => [m.userId ?? `nome:${m.name}`, m]) ?? []).values()].map((m) => ({
    userId: m.userId,
    name: (m.userId && media.people[m.userId]?.name) || m.name,
    image: (m.userId && media.people[m.userId]?.image) || null,
  }));

  useEffect(() => {
    const saved = readStorage<string>(VIEW_STORAGE_KEY, "liturgia");
    if (saved === "cifras") setView("cifras");
    if (saved === "midia" && showMediaTab) setView("midia");
  }, []);

  function handleViewChange(next: string) {
    const nextView: ServiceViewTab = next === "cifras" ? "cifras" : next === "midia" ? "midia" : "liturgia";
    setView(nextView);
    writeStorage(VIEW_STORAGE_KEY, nextView);
  }

  // Modo Palco pela aba Roteiro: o Palco vive na aba Cifras, então vai até lá sem guardar a troca e
  // volta ao mesmo ponto na saída.
  const [roteiroStage, setRoteiroStage] = useState(false);
  const roteiroScroll = useRef<number | null>(null);
  function enterRoteiroStage() {
    roteiroScroll.current = window.scrollY;
    pushStageModeEntry();
    setRoteiroStage(true);
    setView("cifras");
  }
  function leaveRoteiroStage() {
    setRoteiroStage(false);
    setView("liturgia");
  }
  useEffect(() => {
    if (view !== "liturgia" || roteiroStage || roteiroScroll.current === null) return;
    const top = roteiroScroll.current;
    roteiroScroll.current = null;
    requestAnimationFrame(() => window.scrollTo({ top }));
  }, [view, roteiroStage]);
  const hasRoteiro = !!service?.plan?.sections?.some((section) => (section.units ?? []).length > 0);

  async function handlePublish() {
    if (!service) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/services/${service.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PUBLISHED" }),
      });
      if (!res.ok) throw new Error("Failed to publish");
      await Promise.all([
        mutate(`/api/services/${serviceSlug}`),
        mutate("/api/services?view=list"),
      ]);
      toast.success(t("draftPublishedToast"));
    } catch {
      toast.error(t("publishError"));
    } finally {
      setPublishing(false);
    }
  }

  return (
    <ConversationsProvider
      enabled={!!service && service.scope !== "PERSONAL" && conversationKinds.length > 0}
      kinds={conversationKinds}
      slug={service?.slug ?? null}
      showTab={(kind) => handleViewChange(kind === MEDIA_TASK ? "midia" : "cifras")}
    >
    <OpenConversationFromLink ready={!!service} />
    <ConversationsLayout panel={<ConversationsPanel service={service} />}>
    <ServiceConfigProvider>
      <div className="stage-mode-hidden">
        <ServiceHeader service={service} />
      </div>

      {service?.status === "DRAFT" && (
        <div className="stage-mode-hidden px-page pb-[var(--space-title-bottom)]">
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-lg border border-warning-border bg-warning-subtle py-2 pr-2 pl-3 text-sm font-medium text-warning-text"
          >
            <span className="inline-flex min-h-8 min-w-0 items-center gap-2">
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              {t("draftBannerText")}
            </span>
            {service.canPublish === true && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={publishing}
                onClick={handlePublish}
              >
                {publishing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  t("publishService")
                )}
              </Button>
            )}
          </div>
        </div>
      )}

      <Tabs value={view} onValueChange={handleViewChange} className="flex flex-col gap-0">
        <div className="stage-mode-hidden flex items-center justify-between gap-2 px-page pb-4">
          <TabsList aria-label="Visão do culto" className="h-11 p-1 bg-muted/50">
            <TabsTrigger value="liturgia" className="h-full min-w-0 px-3 cursor-pointer sm:min-w-24 sm:px-4">
              <ListOrdered aria-hidden="true" className="max-sm:hidden" />
              Roteiro
            </TabsTrigger>
            <TabsTrigger value="cifras" className="h-full min-w-0 px-3 cursor-pointer sm:min-w-24 sm:px-4">
              <Music aria-hidden="true" className="max-sm:hidden" />
              Cifras
            </TabsTrigger>
            {showMediaTab && (
              <TabsTrigger value="midia" className="h-full min-w-0 px-3 cursor-pointer sm:min-w-24 sm:px-4">
                <MonitorPlay aria-hidden="true" className="max-sm:hidden" />
                Mídia
              </TabsTrigger>
            )}
          </TabsList>
          {service && view === "cifras" && <ServiceActionsBar />}
          {service && view === "midia" && (
            <div className="flex items-center gap-1.5">
              <MediaLayoutButton layout={mediaLayout} onChange={setMediaLayout} />
              <Button
                type="button"
                variant="soft"
                aria-label={crewPeople.length > 0 ? `Equipe do dia: ${crewPeople.map((p) => p.name).join(", ")}` : "Equipe do dia"}
                className={crewPeople.length > 0 ? undefined : "max-sm:size-9 max-sm:px-0"}
                onClick={() => setCrewOpen(true)}
              >
                {/* Com equipe escalada, as fotos (até 3, sobrepostas) tomam o lugar do ícone, à esquerda; no celular ficam sozinhas */}
                {crewPeople.length > 0 ? <LeaderAvatars people={crewPeople} /> : <Users aria-hidden="true" />}
                <span className="max-sm:sr-only">Equipe</span>
              </Button>
            </div>
          )}
        </div>

        <TabsContent value="liturgia" className="mt-0">
          <Main className="pt-2 pb-4 sm:pb-5 lg:pb-8">
            {/* Folga no fim para o botão flutuante não cobrir a última linha. */}
            <div className={hasRoteiro ? "pb-20" : undefined}>
              <ServiceLiturgyView service={service} />
            </div>
            {hasRoteiro && <StageEntryButton onClick={enterRoteiroStage} />}
          </Main>
        </TabsContent>

        {showMediaTab && (
          <TabsContent value="midia" className="mt-0">
            <Main className="pt-2 pb-4 sm:pb-5 lg:pb-8">
              <ServiceMediaView service={service} crewOpen={crewOpen} onCrewOpenChange={setCrewOpen} layout={mediaLayout} />
            </Main>
          </TabsContent>
        )}

        <TabsContent value="cifras" className="mt-0">
          <Main className="pt-2 pb-4 sm:pb-5 lg:pb-8">
            <ServiceView
              service={service ?? null}
              openStageAsRoteiro={roteiroStage}
              onRoteiroStageExit={leaveRoteiroStage}
            />
          </Main>
        </TabsContent>
      </Tabs>
    </ServiceConfigProvider>
    </ConversationsLayout>
    </ConversationsProvider>
  );
}

/**
 * Chegando pela central única de notificações (`/services/<slug>?conversa=<tipo>|<ref>`): abre a central já nessa
 * conversa e leva até aquilo de que ela trata (troca de aba se preciso). Depois tira o parâmetro do endereço, para
 * recarregar ou voltar não reabrir. Conversa de um tipo que a pessoa não usa é ignorada.
 */
function OpenConversationFromLink({ ready }: { ready: boolean }) {
  const ctx = useConversationsPanel();
  const done = useRef(false);
  const { enabled, kinds, openInPanel, goTo } = ctx;
  useEffect(() => {
    if (done.current || !ready || !enabled) return;
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("conversa");
    if (!raw) return;
    done.current = true;
    url.searchParams.delete("conversa");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    const cut = raw.indexOf("|");
    const kind = raw.slice(0, cut);
    const ref = raw.slice(cut + 1);
    if (cut < 1 || !ref || !isConversationKind(kind) || !kinds.includes(kind)) return;
    openInPanel({ kind, ref });
    goTo({ kind, ref });
  }, [ready, enabled, kinds, openInPanel, goTo]);
  return null;
}

/**
 * A partir de 1024px, com a central de conversas aberta, a página ganha uma coluna à direita para ela: o painel
 * empurra o conteúdo em vez de cobri-lo (nada fica escondido embaixo dele). No Modo Palco a coluna some
 * (`app/globals.css`). Abaixo de 1024px a central é uma gaveta e a página não muda.
 */
function ConversationsLayout({ panel, children }: { panel: React.ReactNode; children: React.ReactNode }) {
  const { panelOpen } = useConversationsPanel();
  const wide = useMediaQuery("(min-width: 1024px)");
  // A mesma árvore aberta ou fechada (só muda a grade): abrir o painel não remonta a página nem perde o estado dela.
  return (
    <div className={panelOpen && wide ? "conversations-layout grid grid-cols-[minmax(0,1fr)_22.5rem] items-start" : undefined}>
      <div className="min-w-0">{children}</div>
      {panel}
    </div>
  );
}
