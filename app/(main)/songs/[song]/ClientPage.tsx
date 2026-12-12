"use client";

import { useFetchArrangement } from "#api-client";
import Main from "@/components/common/Main";
import SongConfigProvider, {
  useSongConfig,
} from "@/components/config/SongConfig";
import ArrangementHeader from "@/components/song/ArrangementHeader";
import ArrangementView, { ArrangementViewHandle } from "@/components/song/ArrangementView";
import SongMap from "@/components/song/SongMap";
import { useAutoRevalidate } from "@/hooks/useAutoRevalidate";
import { ClientArrangement } from "@/prisma/models";
import { useRef } from "react";

type ClientPageProps = {
  songSlug: string;
  arrangementId?: number;
  canEdit?: boolean;
  canViewHistory?: boolean;
};
export default function ClientPage({
  songSlug,
  arrangementId,
  canEdit = true,
  canViewHistory = false,
}: ClientPageProps) {
  const { arrangement } = useFetchArrangement(songSlug, arrangementId);
  // Cifra corrigida em outro aparelho aparece aqui sem recarregar.
  useAutoRevalidate(
    (key) => Array.isArray(key) && typeof key[0] === "string" && key[0].startsWith(`/api/songs/${songSlug}/arrangements/`)
  );

  return (
    <SongConfigProvider>
      <ArrangementHeader
        arrangement={arrangement}
        canEdit={canEdit}
        canViewHistory={canViewHistory}
      />
      <Main className="pb-4 sm:pb-5 lg:pb-8">
        <ArrangementBody arrangement={arrangement} />
      </Main>
    </SongConfigProvider>
  );
}

// Mapa da música + cifra. O espaçamento é sempre o vão entre blocos da cifra
// (--block-gap de ArrangementView: 1em normal / 0.5em compacto, na fonte da
// cifra): entre o título e o mapa e entre o mapa e a cifra.
function ArrangementBody({ arrangement }: { arrangement: ClientArrangement | null }) {
  const { fontSize, density } = useSongConfig();
  const viewRef = useRef<ArrangementViewHandle>(null);
  const blockGap = (density === "compact" ? 0.5 : 1) * fontSize;

  return (
    <div style={{ paddingTop: blockGap }}>
      {arrangement?.units && arrangement.units.length > 0 && (
        <div style={{ marginBottom: blockGap }}>
          <SongMap
            units={arrangement.units}
            onSelectUnit={(index) => viewRef.current?.selectUnit(index)}
          />
        </div>
      )}
      <ArrangementView ref={viewRef} arrangement={arrangement} collapsible />
    </div>
  );
}
