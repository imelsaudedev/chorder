import { Compass, LayoutTemplate, Clapperboard, Library, MonitorPlay, Palette, Sparkles, Tags, Users, type LucideIcon } from "lucide-react";

export type AdminSection = {
  id: string;
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

export type AdminSectionGroup = { title: string; sections: AdminSection[] };

/**
 * Todas as seções do Admin, por grupo: alimenta a tela inicial (`/admin`) e a coluna lateral no desktop.
 * Estatísticas (`/admin/stats`) e Design system (`/design-system`) existem, mas estão fora do menu por enquanto.
 */
export const ADMIN_GROUPS: AdminSectionGroup[] = [
  {
    title: "Pessoas e acesso",
    sections: [
      { id: "users", href: "/admin/users", title: "Pessoas", description: "Contas e perfis (Admin, Louvor, Mídia)", icon: Users },
    ],
  },
  {
    title: "Liturgias",
    sections: [
      { id: "templates", href: "/admin/templates", title: "Modelos de liturgia", description: "Esqueletos para criar cultos", icon: LayoutTemplate },
      { id: "tipos-de-item", href: "/admin/tipos-de-item", title: "Tipos de item", description: "Nomes, cores e ordem dos itens do roteiro", icon: Palette },
      { id: "funcoes-midia", href: "/admin/funcoes-midia", title: "Funções da mídia", description: "Áudio, Projeção, OBS, Luzes e outras", icon: Clapperboard },
    ],
  },
  {
    title: "Músicas",
    sections: [
      { id: "tags", href: "/admin/tags", title: "Tags", description: "Grupos e tags de classificação", icon: Tags },
      { id: "catalogo", href: "/admin/catalogo", title: "Catálogo", description: "Revisar títulos, letras e tags", icon: Library },
      { id: "holyrics", href: "/admin/holyrics", title: "Holyrics", description: "Vincular músicas ao programa de projeção", icon: MonitorPlay },
      { id: "embeddings", href: "/admin/embeddings", title: "Busca semântica", description: "Indexar músicas para a busca por significado", icon: Sparkles },
      { id: "mapa", href: "/admin/mapa", title: "Mapa de músicas", description: "Explorar e clusterizar músicas por significado", icon: Compass },
    ],
  },
];

export const ADMIN_SECTIONS: AdminSection[] = ADMIN_GROUPS.flatMap((g) => g.sections);
