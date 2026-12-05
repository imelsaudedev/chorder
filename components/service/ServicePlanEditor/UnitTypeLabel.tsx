"use client";

import { ClientServiceSection } from "@/prisma/models";
import { createContext, useContext, useMemo } from "react";
import { UNIT_CONFIG, ServiceUnitTypeValue } from "./unitConfig";

/**
 * Nome do tipo ao lado do ícone, na cor dele, na lista do Roteiro e da Mídia. Só a partir
 * de `lg` (desktop e tablet na horizontal); no celular e no tablet em pé fica só o ícone.
 *
 * A coluna tem a largura do nome **mais longo entre os tipos que estão no plano**, mais
 * 13px de vão até o título: só nomes curtos, coluna estreita; entrou "Encenação", alarga.
 * Sem medir nada por script: cada célula empilha, invisíveis, todos os nomes presentes
 * (mesma fonte), e o nome visível vai por cima. Todas as células ficam com a mesma
 * largura, então os títulos começam na mesma linha vertical. Sem `type` vira só o espaço
 * (ex.: "Término previsto").
 */
export const TYPE_LABEL_COLUMN = "hidden shrink-0 text-sm font-semibold leading-[22px] lg:block";

/**
 * Aproxima o nome do ícone: metade do vão que a coluna do ícone deixaria. A linha toda
 * puxa junto, então segue alinhada.
 *  - `timeline` (leitura do Roteiro e Mídia): ícone de 20px numa coluna de 40px, 10px → 5px;
 *  - `boxed` (cartões da edição): ícone de 20px numa coluna de 36px, 8px → 6px.
 * "Término previsto" usa o mesmo puxão da sua lista, para continuar alinhado.
 */
export const TYPE_LABEL_PULL = { timeline: "lg:-ml-[5px]", boxed: "lg:-ml-0.5" } as const;

const ALL_LABELS = Object.values(UNIT_CONFIG).map((c) => c.label);

/** Nomes dos tipos presentes na lista; sem provedor valem todos. */
const TypeColumnContext = createContext<string[] | null>(null);

/** Envolve uma lista inteira (todas as seções), para a coluna valer igual em todas. */
export function TypeColumnProvider({
  sections,
  children,
}: {
  sections: ClientServiceSection[];
  children: React.ReactNode;
}) {
  const key = sections.flatMap((s) => (s.units ?? []).map((u) => u.type)).join(",");
  const labels = useMemo(() => {
    const types = new Set(key ? key.split(",") : []);
    return [...types].map((t) => UNIT_CONFIG[t as ServiceUnitTypeValue]?.label ?? t);
  }, [key]);
  return <TypeColumnContext.Provider value={labels}>{children}</TypeColumnContext.Provider>;
}

export default function UnitTypeLabel({ type, className = "" }: { type?: string; className?: string }) {
  const labels = useContext(TypeColumnContext) ?? ALL_LABELS;
  const config = type ? UNIT_CONFIG[type as ServiceUnitTypeValue] : undefined;
  return (
    <span className={`${TYPE_LABEL_COLUMN} ${className}`} aria-hidden={config ? undefined : true}>
      <span className="grid pr-[13px]">
        {labels.map((label) => (
          <span key={label} aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-nowrap">
            {label}
          </span>
        ))}
        <span className={`col-start-1 row-start-1 whitespace-nowrap ${config?.color ?? ""}`}>
          {config?.label ?? ""}
        </span>
      </span>
    </span>
  );
}
