"use client";

import { DEFAULT_ITEM_TYPE_SETTINGS, type ItemTypeSettings } from "@/lib/item-type-settings";
import { createContext, useContext, useMemo } from "react";
import { UNIT_CONFIG, type ServiceUnitTypeValue, type UnitConfig } from "./unitConfig";

// Nomes e ordem dos tipos de item com os ajustes do Admin (Admin → Tipos de item).
// Alimentado pelo layout principal; sem provedor (testes, histórias) valem os padrões.
// As cores não passam por aqui: o layout sobrepõe os tokens `--unit-*` no CSS.

const UnitTypesContext = createContext<ItemTypeSettings>(DEFAULT_ITEM_TYPE_SETTINGS);

export function UnitTypesProvider({ settings, children }: { settings: ItemTypeSettings; children: React.ReactNode }) {
  return <UnitTypesContext.Provider value={settings}>{children}</UnitTypesContext.Provider>;
}

export type UnitTypes = {
  /** Ícone, classe da cor e nome (já com o ajuste) do tipo; `undefined` para tipo desconhecido. */
  config: (type: string) => UnitConfig | undefined;
  /** Nome do tipo (o ajustado), ou o próprio código se o tipo for desconhecido. */
  label: (type: string) => string;
  /** Os tipos pedidos, na ordem escolhida no Admin. */
  sort: (types: readonly ServiceUnitTypeValue[]) => ServiceUnitTypeValue[];
  /** Nomes de todos os tipos. */
  allLabels: string[];
};

export function unitTypesFrom(settings: ItemTypeSettings): UnitTypes {
  const config = (type: string) => {
    const base = UNIT_CONFIG[type as ServiceUnitTypeValue];
    return base ? { ...base, label: settings.labels[type as ServiceUnitTypeValue] ?? base.label } : undefined;
  };
  return {
    config,
    label: (type) => config(type)?.label ?? type,
    sort: (types) => [...types].sort((a, b) => settings.order.indexOf(a) - settings.order.indexOf(b)),
    allLabels: settings.order.map((t) => settings.labels[t]),
  };
}

export function useUnitTypes(): UnitTypes {
  const settings = useContext(UnitTypesContext);
  return useMemo(() => unitTypesFrom(settings), [settings]);
}
