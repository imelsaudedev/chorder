"use client";

import StageMode, { StageFlowEntry, StageRoteiroEntry } from "@/components/service/StageMode";
import StageEntryButton from "@/components/service/StageMode/StageEntryButton";
import { formatTime, useServiceTimeline } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";
import { useAudioPlayer } from "@/components/common/AudioPlayer/context";
import { useYoutubePlayer } from "@/components/common/YoutubePlayer/context";
import { useServiceConfig } from "@/components/config/ServiceConfig";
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
import { Button } from "@/components/ui/button";
import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
import { useMediaBarOpen } from "@/hooks/useMediaBarOpen";
import { ClientService, ClientServiceUnit } from "@/prisma/models";
import { pushStageModeEntry } from "@/components/service/StageMode/useStageModeHistory";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { isServiceKey } from "./isServiceKey";
import { ServiceEditAccessProvider } from "./ServiceEditAccess";
import ServiceSongUnitView from "./ServiceSongUnitView";
import { useSongBlockComments } from "./useSongBlockComments";
import { useServiceTransposes } from "./useServiceTransposes";

type ServiceViewProps = {
  service: ClientService | null;
  /** Pedido da aba Roteiro: abre o Palco direto, sem cifras. */
  openStageAsRoteiro?: boolean;
  /** Saiu do Palco aberto pela aba Roteiro. */
  onRoteiroStageExit?: () => void;
};

type SongEntry = {
  /** Posição entre as músicas do culto inteiro (0, 1, 2...). */
  songIndex: number;
  unit: ClientServiceUnit;
};

type SectionBlock = {
  id: string;
  /** Nulo quando o culto não tem plano (lista simples, sem cabeçalho de seção). */
  label: string | null;
  entries: SongEntry[];
};

export default function ServiceView({ service, openStageAsRoteiro = false, onRoteiroStageExit }: ServiceViewProps) {
  const t = useTranslations("Messages");
  const { density, fontSize } = useServiceConfig();
  const { isOpen: isAudioOpen, close: closeAudio } = useAudioPlayer();
  const { close: closeYoutube } = useYoutubePlayer();
  const isMediaOpen = useMediaBarOpen();
  // Balão de comentários em cada bloco da cifra (só aqui, na tela normal; o Modo Palco não tem).
  const blockComments = useSongBlockComments();
  const [isStageMode, setIsStageMode] = useState(false);
  // Música em que o Modo Palco abre e, ao sair, onde a tela normal volta.
  const [stageIndex, setStageIndex] = useState(0);
  // Elevado acima do modo normal e do Modo Palco: trocar de um pro outro não
  // pode resetar um tom que já foi ajustado na sessão (bug: "tom volta ao
  // original ao entrar no Modo Palco"). O tom do culto é decidido em grupo; o ajuste de cada
  // pessoa fica só no aparelho (localStorage) e sobrevive a recarregar a página.
  const { transposes, setTranspose } = useServiceTransposes(
    (service?.units ?? []).filter((u): u is ClientServiceUnit => u?.type === "SONG")
  );
  // Achado em teste manual: "entrar no modo palco perde a edição e
  // descarta o que era feito" — trocar pro Modo Palco desmonta a árvore
  // normal inteira (ver o `if (isStageMode)` abaixo), levando junto
  // qualquer ServiceSongUnitEditForm aberto, sem avisar. Indexado pela
  // posição entre as músicas, igual `transposes`.
  const [unsavedEdits, setUnsavedEdits] = useState(() =>
    (service?.units ?? [])
      .filter((u): u is ClientServiceUnit => u?.type === "SONG")
      .map(() => false)
  );
  const [confirmStageModeOpen, setConfirmStageModeOpen] = useState(false);
  // Rolagem automática do Palco ligada: trocar o conteúdo no meio dela faria o texto pular.
  const [isStageScrolling, setIsStageScrolling] = useState(false);

  // Cifra corrigida em outro aparelho aparece aqui sem recarregar. Pausa com edição com alterações
  // abertas e com a rolagem automática do Palco rodando; a atualização vem na consulta seguinte.
  useAutoRevalidate(
    (key) => !!service && isServiceKey(key, service),
    { enabled: !!service && !unsavedEdits.some(Boolean) && !isStageScrolling }
  );
  // Horários previstos, os mesmos da aba Roteiro (início do culto + durações).
  const timings = useServiceTimeline(service ?? ({ plan: null, date: new Date() } as ClientService));
  // Indexado pela posição entre as músicas.
  const songRefs = useRef<(HTMLDivElement | null)[]>([]);
  const shouldRestoreScroll = useRef(false);

  // Em efeito, e não no estado inicial: o tom guardado no aparelho já precisa ter sido lido.
  useEffect(() => {
    if (!openStageAsRoteiro) return;
    closeAudio();
    closeYoutube();
    setIsStageMode(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openStageAsRoteiro]);

  useEffect(() => {
    if (isStageMode || !shouldRestoreScroll.current) return;
    shouldRestoreScroll.current = false;
    songRefs.current[stageIndex]?.scrollIntoView({ block: "start" });
  }, [isStageMode, stageIndex]);

  if (!service) return null;
  if (!service.units) throw new Error("Service units are not available");

  const songUnits = service.units.filter((u): u is ClientServiceUnit => u?.type === "SONG");
  const gapClass = density === "compact" ? "gap-4" : "gap-10";

  // Agrupa as músicas pelas seções do culto. As músicas do plano casam com
  // songUnits pela posição (ambas seguem a mesma ordem), pois o JSON do plano
  // pode ter arrangementIds desatualizados/nulos após o primeiro save. Músicas
  // ainda sem arranjo não entram (nem avançam a posição) e seções sem música
  // não aparecem.
  const blocks: SectionBlock[] = [];
  const sections = service.plan?.sections ?? [];
  if (sections.length === 0) {
    const entries = songUnits.map((unit, songIndex) => ({ songIndex, unit }));
    blocks.push({ id: "all", label: null, entries });
  } else {
    let songCursor = 0;
    sections.forEach((section) => {
      const entries: SongEntry[] = [];
      (section.units ?? []).forEach((planUnit) => {
        if (planUnit.type !== "SONG") return;
        if (!planUnit.arrangement?.song) return;
        const flat = songUnits[songCursor];
        if (!flat) return;
        entries.push({ songIndex: songCursor, unit: flat });
        songCursor += 1;
      });
      if (entries.length > 0) {
        blocks.push({ id: section.id, label: section.label, entries });
      }
    });
  }
  const hasSongs = blocks.some((block) => block.entries.length > 0);

  // Ordem completa do culto pro Modo Palco: as músicas (mesma regra de casamento
  // acima) e, entre elas, os itens que não são música (fala, oração, leitura,
  // avisos, sermão) — o conteúdo deles vive no plano, não nas unidades planas.
  // O Palco mostra os itens nas vistas "Roteiro" e "Tudo".
  const stageFlow: StageFlowEntry[] = [];
  const stageRoteiro: StageRoteiroEntry[] = [];
  if (sections.length === 0) {
    songUnits.forEach((unit, songIndex) => {
      stageFlow.push({ kind: "song", songIndex });
      stageRoteiro.push({ unit, songIndex });
    });
  } else {
    let flowCursor = 0;
    sections.forEach((section) => {
      (section.units ?? []).forEach((planUnit) => {
        if (planUnit.type === "SONG") {
          const flat = songUnits[flowCursor];
          // Música ainda sem arranjo: não tem cifra, mas faz parte do roteiro.
          if (!planUnit.arrangement?.song || !flat) {
            stageRoteiro.push({ unit: planUnit });
            return;
          }
          stageFlow.push({ kind: "song", songIndex: flowCursor });
          // Arranjo e tom vêm da música do culto; duração e comentário, do plano.
          stageRoteiro.push({
            unit: { ...planUnit, arrangement: flat.arrangement, semitoneTranspose: flat.semitoneTranspose },
            songIndex: flowCursor,
          });
          flowCursor += 1;
        } else {
          stageFlow.push({ kind: "item", unit: planUnit });
          stageRoteiro.push({ unit: planUnit });
        }
      });
    });
  }

  const stageTimes: Record<string, string> = {};
  sections.forEach((section, si) => {
    (section.units ?? []).forEach((planUnit, ui) => {
      const timing = timings[si]?.units[ui];
      if (timing) stageTimes[planUnit.clientId] = formatTime(timing.startTime);
    });
  });

  function doEnterStageMode() {
    // Primeira música cujo fim ainda está na tela.
    const visibleIndex = songRefs.current.findIndex((el) => el && el.getBoundingClientRect().bottom > 0);
    setStageIndex(Math.max(0, visibleIndex));
    pushStageModeEntry();
    // Entrar no Palco fecha qualquer mídia tocando (decisão: mídia e Modo
    // Palco não convivem — evita sobreposição e referência tocando fora de contexto).
    closeAudio();
    closeYoutube();
    setIsStageMode(true);
  }

  // Só confirma quando há edição de cifra realmente ABERTA e alterada —
  // entrar no Palco só olhando a leitura, ou com um editor aberto mas sem
  // nenhuma alteração, não perde nada, não precisa perguntar.
  function enterStageMode() {
    if (unsavedEdits.some(Boolean)) {
      setConfirmStageModeOpen(true);
      return;
    }
    doEnterStageMode();
  }

  if (isStageMode) {
    return (
      <StageMode
        units={songUnits}
        flow={stageFlow}
        roteiro={stageRoteiro}
        times={stageTimes}
        entry={openStageAsRoteiro ? "roteiro" : "cifras"}
        initialIndex={openStageAsRoteiro ? 0 : stageIndex}
        initialFontSize={fontSize}
        initialTransposes={transposes}
        onTransposeChange={setTranspose}
        onAutoScrollChange={setIsStageScrolling}
        onExit={(index) => {
          setStageIndex(index);
          shouldRestoreScroll.current = true;
          setIsStageMode(false);
          if (openStageAsRoteiro) onRoteiroStageExit?.();
        }}
      />
    );
  }

  if (!hasSongs) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        Nenhuma música definida para este culto ainda.
      </p>
    );
  }

  return (
    <ServiceEditAccessProvider value={service.canEdit !== false}>
      <div
        // Folga no fim para o botão flutuante não cobrir a última linha.
        className={`flex flex-col gap-14 ${isMediaOpen ? "pb-40" : "pb-20"}`}
        style={{ fontSize: `${fontSize}px` }}
      >
        {blocks.map((block) => (
          <section key={block.id}>
            {block.label !== null && (
              <h2 className="mb-4 flex min-h-8 items-center border-b border-border text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {block.label || "Seção"}
              </h2>
            )}
            <div className={`flex flex-col ${gapClass}`}>
              {block.entries.map((entry) => (
                <div
                  key={entry.songIndex}
                  ref={(el) => {
                    songRefs.current[entry.songIndex] = el;
                  }}
                >
                  <ServiceSongUnitView
                    unit={entry.unit}
                    transpose={transposes[entry.songIndex] ?? 0}
                    onTransposeChange={(value) => setTranspose(entry.songIndex, value)}
                    blockComments={blockComments.forArrangement}
                    onUnsavedEditChange={(hasUnsavedEdit) =>
                      setUnsavedEdits((prev) =>
                        prev.map((v, i) => (i === entry.songIndex ? hasUnsavedEdit : v))
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <StageEntryButton onClick={enterStageMode} />

      {/* Mesmo texto/padrão do ConfirmDiscardDialog (D11), mas controlado
          aqui em vez de via trigger — a decisão de perguntar ou não
          (unsavedEdits.some) acontece no clique do botão Palco, antes de
          qualquer diálogo existir. */}
      <AlertDialog open={confirmStageModeOpen} onOpenChange={setConfirmStageModeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("discardChanges")}</AlertDialogTitle>
            <AlertDialogDescription>{t("discardChangesDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button variant="outline" onClick={doEnterStageMode}>
                {t("discard")}
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ServiceEditAccessProvider>
  );
}
