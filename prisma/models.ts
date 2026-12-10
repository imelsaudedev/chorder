import type { ServiceLeaderEntry } from "@/lib/service-leaders";
import type { MediaSeed } from "@/schemas/service-media";
import {
  ArrangementAudio,
  Prisma,
  Service,
  ServiceScope,
  ServiceSharePermission,
  ServiceStatus,
  ServiceTemplate,
  Song,
  SongArrangement,
  SongUnit,
  SongUnitType,
  Tag,
  TagGroup,
} from "@prisma/client";

export type {
  ArrangementAudio,
  ServiceScope,
  ServiceSharePermission,
  ServiceStatus,
  ServiceTemplate,
  Song,
  SongArrangement,
  SongUnit,
  SongUnitType,
  Tag,
  TagGroup,
};

export type ClientArrangementAudio = Omit<Pick<ArrangementAudio, "id" | "url" | "label" | "order">, "id"> & { id?: number };

export type ClientTag = Pick<Tag, "id" | "name"> & {
  group: Pick<TagGroup, "id" | "name" | "color">;
};

export type ClientTagGroup = Pick<
  TagGroup,
  "id" | "name" | "color" | "description" | "presentation" | "selection" | "isProposed"
> & {
  tags: (Pick<Tag, "id" | "name" | "description" | "color" | "pattern" | "imageUrl"> & {
    songCount?: number;
  })[];
};

export const SERVICE_UNIT_TYPES = [
  "SONG",
  "FALA",
  "LEITURA",
  "ORACAO",
  "AVISOS",
  "SERMAO",
  "VIDEO",
  "ENCENACAO",
  "OUTRO",
] as const;

export const SERVICE_SECTION_TYPES = [
  "PRE_CULTO",
  "CULTO",
  "POS_CULTO",
  "ESPECIAL",
] as const;

export type ServiceSectionType = typeof SERVICE_SECTION_TYPES[number];

export const SONG_UNIT_TYPES = [
  "BLOCK",
  "INTRO",
  "VERSE",
  "PRECHORUS",
  "CHORUS",
  "BRIDGE",
  "INTERLUDE",
  "SOLO",
  "ENDING",
  "TEXT",
] as const;

export type ClientSong = Omit<Song, "id" | "legacyId" | "holyricsId"> & {
  id?: number;
  holyricsId?: string | null;
  arrangements?: ClientArrangement[];
  tags?: ClientTag[];
  // Preenchidos quando retrieveSongs é chamado com withUsageStats.
  lastUsedAt?: Date | null;
  // Em quantas liturgias (não apagadas) a música aparece; mais de uma vez no mesmo culto conta uma só.
  usageCount?: number;
};
export type ClientArrangement = Omit<
  SongArrangement,
  "id" | "songId"
> & {
  id?: number;
  songId?: number;
  song?: ClientSong;
  units?: ClientSongUnit[];
  audios: ClientArrangementAudio[];
};
export type ClientSongUnit = Omit<SongUnit, "id" | "arrangementId" | "uid"> & {
  id?: number;
  arrangementId?: number;
  /** Id estável do bloco. Opcional aqui: dados antigos no aparelho não o têm; o servidor preenche. */
  uid?: string;
};
export type ClientServiceUnit = {
  id?: number;
  // Id estável gerado no client, não muda mesmo quando arrangementId muda
  // (ex: ao trocar a música de um item). Usado pra diffar o plano no save
  // e como key de reconciliação no editor.
  clientId: string;
  type: (typeof SERVICE_UNIT_TYPES)[number];
  arrangementId: number | null;
  semitoneTranspose: number | null;
  order: number;
  arrangement?: ClientArrangement | null;
  serviceId?: number;
  durationMin?: number | null;
  label?: string | null;
  metadata?: Prisma.JsonValue;
  /** Ações da Mídia pré-salvas, vindas do modelo; só existem até o culto ser criado (ver `buildSectionsFromTemplate`). */
  mediaSeed?: MediaSeed[];
};

export type ClientServiceSection = {
  id: string;
  type: ServiceSectionType;
  label: string;
  order: number;
  units: ClientServiceUnit[];
};

export type ClientServiceTemplate = Omit<ServiceTemplate, "id"> & {
  id?: number;
};

/** Liturgia como a lista de Liturgias a vê: sem o plano, com o resumo pronto. */
export type ServiceListItem = Pick<Service, "slug" | "title" | "date" | "worshipLeader"> & {
  /** Pregador(es), tema e texto: vêm dos itens Sermão do plano (lib/sermon-summary.ts), não de colunas. */
  preacher: string | null;
  sermonTheme: string | null;
  sermonReference: string | null;
  status?: ServiceStatus;
  scope?: ServiceScope;
  isSharedWithMe?: boolean;
  /** Nomes de quem conduz, um por pessoa (`worshipLeader` é o texto junto, "Hugo e Ana"). */
  leaders?: string[];
  /** Quem conduz, com a foto da conta (quando há): a lista de Liturgias mostra foto e nome. */
  leaderPeople?: { userId: string | null; name: string; image: string | null }[];
  startTime: string | null;
  songCount: number;
  /** Títulos das músicas, na ordem da liturgia (a busca da lista usa isto). */
  songTitles: string[];
  updatedAt: Date;
};

export type ServicePlan = {
  startTime?: string | null;
  sections: ClientServiceSection[];
};

export type ClientService = Omit<
  Service,
  "id" | "legacyId" | "plan" | "updatedAt" | "status" | "scope" | "createdById" | "shareToken"
> & {
  id?: number;
  status?: ServiceStatus;
  scope?: ServiceScope;
  createdById?: string | null;
  shareToken?: string | null;
  isOwner?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canPublish?: boolean;
  canManageShareLink?: boolean;
  canManagePeopleShares?: boolean;
  units?: ClientServiceUnit[];
  plan?: ServicePlan | null;
  /** Quem conduz (uma ou mais pessoas). Vazio em culto antigo: use `leadersOf`. */
  leaders?: ServiceLeaderEntry[];
  /** Os mesmos dirigentes, com a foto da conta, só para exibir (não vai no salvamento). */
  leaderPeople?: { userId: string | null; name: string; image: string | null }[];
  /** Quem prega (itens Sermão), com a foto da conta, só para exibir. */
  preacherPeople?: { userId: string | null; name: string; image: string | null }[];
  // Presente em cultos já salvos — o client manda de volta o valor que carregou
  // pra detectar se alguém mais salvou o mesmo culto nesse meio tempo (ver
  // syncPlanArrangements/createOrUpdateService em prisma/data.ts).
  updatedAt?: Date;
};

export type RecentServiceEntry = {
  slug: string;
  title: string | null;
  date: Date;
  worshipLeader: string | null;
  songs: string[];
};

export type SongStat = {
  slug: string;
  title: string;
  count: number;
};

export type LeaderStat = {
  name: string;
  totalServices: number;
  topSongs: SongStat[];
};

export type StatsData = {
  totalSongs: number;
  topSongs: SongStat[];
  byLeader: LeaderStat[];
};
