import { useEffect, useState } from "react";
import { formatTime } from "@/components/service/ServicePlanEditor/hooks/useServiceTimeline";

/** Hora do aparelho ("10:22"), atualizada quando o minuto vira. */
export function useClock(): string {
  const [time, setTime] = useState(() => formatTime(new Date()));
  useEffect(() => {
    // A cada segundo: com o mesmo texto o React não redesenha.
    const timer = setInterval(() => setTime(formatTime(new Date())), 1000);
    return () => clearInterval(timer);
  }, []);
  return time;
}
