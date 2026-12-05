import { UNIT_CONFIG, ServiceUnitTypeValue } from "./unitConfig";

/**
 * Nome do tipo ao lado do ícone, na cor dele, na lista do Roteiro e da Mídia. Só a partir
 * de `lg` (desktop e tablet na horizontal); no celular e no tablet em pé fica só o ícone.
 * A coluna tem largura fixa (cabe "Encenação"), para o título de todos os itens começar
 * na mesma linha vertical. Sem `type` vira só o espaço (ex.: "Término previsto").
 */
export const TYPE_LABEL_COLUMN = "hidden w-24 shrink-0 pr-2 lg:block";

/**
 * Aproxima o nome do ícone: metade do vão que a coluna do ícone deixaria. A linha toda
 * puxa junto (o título vem depois da coluna de largura fixa), então segue alinhada.
 *  - `timeline` (leitura do Roteiro e Mídia): ícone de 20px numa coluna de 40px, 10px → 5px;
 *  - `boxed` (cartões da edição): ícone de 20px numa coluna de 36px, 8px → 6px.
 * "Término previsto" usa o mesmo puxão da sua lista, para continuar alinhado.
 */
export const TYPE_LABEL_PULL = { timeline: "lg:-ml-[5px]", boxed: "lg:-ml-0.5" } as const;

export default function UnitTypeLabel({ type, className = "" }: { type?: string; className?: string }) {
  const config = type ? UNIT_CONFIG[type as ServiceUnitTypeValue] : undefined;
  return (
    <span
      className={`${TYPE_LABEL_COLUMN} truncate text-sm font-semibold leading-[22px] ${config?.color ?? ""} ${className}`}
      aria-hidden={config ? undefined : true}
    >
      {config?.label ?? ""}
    </span>
  );
}
