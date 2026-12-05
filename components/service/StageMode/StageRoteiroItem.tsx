"use client";

import { useUnitTypes } from "@/components/service/ServicePlanEditor/UnitTypesProvider";
import { ServiceUnitTypeValue, UNIT_CONFIG } from "@/components/service/ServicePlanEditor/unitConfig";
import { summarizeUnit } from "@/components/service/ServicePlanEditor/unitSummary";
import { ClientServiceUnit } from "@/prisma/models";
import { useContext } from "react";
import { RoteiroTimesContext } from "./roteiroTimes";

type TypeLabel = (type: string) => string;
// Nomes dos tipos vêm do mesmo registro do editor; quem tem o hook passa o nome ajustado
// no Admin (`useUnitTypes().label`).
const defaultLabel: TypeLabel = (type) => UNIT_CONFIG[type as ServiceUnitTypeValue]?.label ?? "Item";

export function roteiroTypeLabel(unit: ClientServiceUnit, typeLabel: TypeLabel = defaultLabel): string {
  return UNIT_CONFIG[unit.type as ServiceUnitTypeValue] ? typeLabel(unit.type) : "Item";
}

/** Título que aparece na caixa e no cabeçalho do Palco: o rótulo do item, ou o tipo quando não há rótulo. */
export function roteiroTitle(unit: ClientServiceUnit, typeLabel: TypeLabel = defaultLabel): string {
  const type = roteiroTypeLabel(unit, typeLabel);
  return summarizeUnit(unit, type).title ?? type;
}

// Espaço que não quebra: "3" e "min" ficam juntos.
const duration = (unit: ClientServiceUnit) => (unit.durationMin ? `${unit.durationMin}\u00a0min` : null);

/** "Ana · 3 min" — responsável (ou versão, pregador...) e duração, o que existir. */
export function roteiroMeta(unit: ClientServiceUnit, typeLabel: TypeLabel = defaultLabel): string {
  const summary = summarizeUnit(unit, roteiroTypeLabel(unit, typeLabel));
  return [summary.subtitle, duration(unit)].filter(Boolean).join(" · ");
}

type StageRoteiroItemProps = {
  unit: ClientServiceUnit;
  /** Mesma fonte dos blocos da cifra — o corpo do item segue o tamanho escolhido.
   * Sem ela, herda do contêiner (a visão geral escala a fonte do contêiner). */
  fontSize?: number;
  /** Primeiro item de um conjunto logo depois de uma música: vão maior em cima (rolagem). */
  spaceBefore?: boolean;
  /** Último item de um conjunto logo antes de uma música: vão maior embaixo (rolagem). */
  spaceAfter?: boolean;
  /** Vista "Roteiro" (leitura no púlpito): título maior que o texto, entrelinha aberta e margem com teto. */
  reading?: boolean;
};

// Tamanho do tipo (ícone + rótulo) e do horário/duração: cresce com a tela.
// Com teto: com a fonte de leitura grande, o tipo e o horário não precisam crescer junto e a
// primeira linha continua numa linha só.
const TYPE_SIZE =
  "text-[length:min(0.75em,1.25rem)] md:text-[length:min(0.85em,1.5rem)] xl:text-[length:min(0.95em,1.75rem)]";
// Na leitura o horário é um degrau acima do tipo: é o que o dirigente procura de relance.
const READING_TIME_SIZE = "text-[length:min(0.85em,1.5rem)]";

/**
 * Item do roteiro no Modo Palco: na primeira linha, só o que é curto (tipo à esquerda, horário
 * previsto · duração à direita); depois o título dado ao item, quem faz (linha própria, porque pode
 * ser longo) e o conteúdo. O que não existe não ocupa linha. Na vista "Roteiro" as músicas também
 * aparecem assim (versão e tom no lugar de quem faz).
 * Visual dos blocos de música: cantos `rounded-lg` e borda, só que em cinza bem
 * claro. O tipo leva o ícone e a cor do editor do culto (UNIT_CONFIG).
 */
export default function StageRoteiroItem({
  unit,
  fontSize,
  spaceBefore = false,
  spaceAfter = false,
  reading = false,
}: StageRoteiroItemProps) {
  const unitTypes = useUnitTypes();
  const type = roteiroTypeLabel(unit, unitTypes.label);
  const summary = summarizeUnit(unit, type);
  const title = summary.title ?? type;
  const startTime = useContext(RoteiroTimesContext)[unit.clientId];
  const timing = [startTime, duration(unit)].filter(Boolean).join(" · ");
  // Nos avisos o complemento é só a contagem, que a própria lista já mostra. Na música vem
  // também o arranjo e o tom: no Palco quem lê é quem toca.
  const who =
    unit.type === "AVISOS"
      ? null
      : [summary.musical, summary.subtitle].filter(Boolean).join(" · ") || null;
  const config = unitTypes.config(unit.type);
  const Icon = config?.icon;

  const style = fontSize ? { fontSize } : undefined;
  // Em um conjunto de itens o vão é pequeno; entre uma música e o conjunto, 2em.
  const spacing = `${spaceBefore ? "mt-[2em]" : "mt-3"} ${spaceAfter ? "mb-[2em]" : "mb-3"}`;
  // Com a fonte grande, margem proporcional roubaria palavras da linha: na leitura para em 16px.
  const inner = reading ? "px-[min(0.75em,1rem)] py-[min(0.75em,1rem)] leading-normal" : "px-[1em] py-[0.75em] leading-snug";
  const box = `rounded-lg border border-border bg-surface-subtle ${inner} ${spacing}`;

  return (
    <div style={style} className={box}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span className={`flex shrink-0 items-center gap-[0.4em] font-bold uppercase tracking-wider ${TYPE_SIZE} ${config?.color ?? "text-muted-foreground"}`}>
          {Icon && <Icon className="size-[1.25em] shrink-0" aria-hidden />}
          {type}
        </span>
        {timing && (
          <span className={`ml-auto whitespace-nowrap font-semibold tabular-nums text-muted-foreground ${reading ? READING_TIME_SIZE : TYPE_SIZE}`}>{timing}</span>
        )}
      </div>
      {/* Sem título próprio, o título é o próprio tipo: não repete. */}
      {title !== type && (
        <p className={`mt-[0.3em] font-semibold ${reading ? "text-[1.15em] leading-snug" : ""}`}>{title}</p>
      )}
      {who && <p className="text-[0.85em] text-muted-foreground">{who}</p>}
      {summary.detail && <p className="mt-[0.5em] whitespace-pre-line">{summary.detail}</p>}
      {summary.bullets.length > 0 && (
        <ul className="mt-[0.5em] list-disc pl-[1.1em]">
          {summary.bullets.map((bullet, index) => (
            <li key={index}>{bullet}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
