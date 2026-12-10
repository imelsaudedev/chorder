"use client";

import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";

/**
 * Resolver / Resolvida de uma conversa (separado do ✓ da tarefa). Resolvida: tocar reabre. Comentário novo
 * também reabre, no servidor.
 */
export default function ResolveButton({
  resolved,
  onResolve,
  onReopen,
}: {
  resolved: { byName: string } | null;
  onResolve: () => void;
  onReopen: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-pressed={!!resolved}
      title={resolved ? `Resolvida por ${resolved.byName}. Tocar reabre` : "Marcar a conversa como resolvida"}
      onClick={resolved ? onReopen : onResolve}
      className="h-7 shrink-0 gap-1 px-2 text-xs aria-pressed:border-success-border aria-pressed:bg-success-subtle aria-pressed:text-success-text"
    >
      <Check className="size-3.5" aria-hidden="true" />
      {resolved ? "Resolvida" : "Resolver"}
    </Button>
  );
}
