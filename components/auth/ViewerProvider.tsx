"use client";

import {
  canAccessAdmin,
  canEditServiceMedia,
  canEditSongs,
  canSeeUsageStats,
  canUseHolyrics,
  canViewChurchServices,
} from "@/lib/permissions";
import type { UserRole } from "@prisma/client";
import { createContext, ReactNode, useContext, useMemo } from "react";

/**
 * O que a pessoa que está usando o app pode fazer, para as telas esconderem o que ela não pode usar
 * (em vez de mostrar botões desabilitados). Os perfis vêm do servidor (`getLiveUserAuth`, que já
 * considera a simulação de perfis do Admin). Isto só decide o que aparece: quem recusa de verdade é o
 * servidor, em cada rota.
 */
export type Viewer = {
  authenticated: boolean;
  roles: readonly UserRole[];
  isAdmin: boolean;
  /** Cria e edita músicas e arranjos. */
  canEditSongs: boolean;
  /** Abre os cultos da igreja sem link (Mídia, Louvor, Admin). */
  canViewChurchServices: boolean;
  /** Envia a setlist e vincula músicas ao Holyrics. */
  canUseHolyrics: boolean;
  /** Edita a camada de Mídia (notas, arquivos e equipe do dia) da liturgia. */
  canEditServiceMedia: boolean;
  /** Vê o uso das músicas em liturgias. */
  canSeeUsageStats: boolean;
  /** Quem está logado (id, nome e foto), para já vir escolhido como dirigente ao criar uma liturgia. */
  person: { id: string; name: string; image: string | null } | null;
};

export function buildViewer(
  authenticated: boolean,
  roles: readonly UserRole[] | null | undefined,
  person: Viewer["person"] = null
): Viewer {
  const safeRoles = authenticated ? (roles ?? []) : [];
  return {
    authenticated,
    roles: safeRoles,
    isAdmin: canAccessAdmin(safeRoles),
    canEditSongs: canEditSongs(safeRoles),
    canViewChurchServices: canViewChurchServices(safeRoles),
    canUseHolyrics: canUseHolyrics(safeRoles),
    canEditServiceMedia: canEditServiceMedia(safeRoles),
    canSeeUsageStats: canSeeUsageStats(safeRoles),
    person: authenticated ? person : null,
  };
}

// Sem provedor (testes, histórias), vale o mais restrito: visitante.
const ViewerContext = createContext<Viewer>(buildViewer(false, []));

export function ViewerProvider({
  authenticated,
  roles,
  person = null,
  children,
}: {
  authenticated: boolean;
  roles: readonly UserRole[];
  person?: Viewer["person"];
  children: ReactNode;
}) {
  const key = roles.join(",");
  const personKey = person ? `${person.id}|${person.name}|${person.image ?? ""}` : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const viewer = useMemo(() => buildViewer(authenticated, roles, person), [authenticated, key, personKey]);
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export function useViewer(): Viewer {
  return useContext(ViewerContext);
}
