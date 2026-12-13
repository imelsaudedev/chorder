"use client";

import ResponsiveModal from "@/components/common/ResponsiveModal";
import Tag from "@/components/common/Tag";
import PeopleField from "@/components/service/PeopleField";
import type { ServiceLeaderEntry } from "@/lib/service-leaders";
import type { MediaCrewMember, ServiceMediaData } from "@/schemas/service-media";
import type { MediaFunctionItem } from "./useServiceMedia";
import { ChevronRight, Settings } from "lucide-react";
import Link from "next/link";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  functions: MediaFunctionItem[];
  crew: ServiceMediaData["crew"];
  canEdit: boolean;
  onChange: (crew: ServiceMediaData["crew"]) => void;
  /** Fotos de quem tem conta na equipe do dia (por userId), para os chips. */
  photos?: Record<string, string | null>;
  /** Funções e cores da Mídia (configurações). Ausente = sem o atalho (quem não edita a Mídia). */
  settingsHref?: string;
};

/** Equipe do dia: quem faz cada função neste culto. Quem não é da Mídia só lê. */
export default function CrewModal({ open, onOpenChange, functions, crew, canEdit, onChange, settingsHref, photos }: Props) {
  function setPeople(functionId: number, people: ServiceLeaderEntry[]) {
    const others = crew.filter((m) => m.functionId !== functionId);
    const mine: MediaCrewMember[] = people.map((p) => ({ functionId, userId: p.userId, name: p.name }));
    onChange([...others, ...mine]);
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title="Equipe do dia">
      {/* Com muitas funções a lista rola dentro da gaveta. */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-6">
        {functions.map((f) => {
          const people = crew.filter((m) => m.functionId === f.id);
          return (
            <div key={f.id} className="flex flex-col gap-1.5">
              <Tag label={f.name} color={f.color} size="sm" className="w-fit" />
              {canEdit ? (
                <PeopleField
                  kind="media"
                  preferred={f.preferred}
                  images={photos}
                  size="lg"
                  placeholder="Escolher pessoa"
                  value={people.map((m) => ({ userId: m.userId, name: m.name }))}
                  onChange={(next) => setPeople(f.id, next)}
                />
              ) : (
                <p className="text-sm text-foreground">
                  {people.length > 0 ? people.map((m) => m.name).join(", ") : <span className="text-muted-foreground">Ninguém indicado</span>}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {/* Configurações da Mídia (funções, cores e preferenciais): de uso raro, saiu da barra das abas para cá. */}
      {settingsHref && (
        <div className="shrink-0 border-t border-border p-2">
          <Link
            href={settingsHref}
            className="flex h-10 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground"
          >
            <Settings className="size-4" aria-hidden="true" />
            Funções e cores
            <ChevronRight className="ml-auto size-4" aria-hidden="true" />
          </Link>
        </div>
      )}
    </ResponsiveModal>
  );
}
