import { createContext } from "react";

/** Horário previsto de início de cada item ("07:05"), pelo `clientId` do plano. */
export const RoteiroTimesContext = createContext<Record<string, string>>({});
