"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

/**
 * Resolver / Resolvida de uma conversa (separado do ✓ da tarefa). Resolvida: tocar reabre. Comentário novo
 * também reabre, no servidor.
 */
export default function ResolveButton({
  resolved,
  onResolve,
  onReopen,
  className,
}: {
  className?: string;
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
      className={cn(
        "h-7 shrink-0 gap-1 px-2 text-xs hover:bg-muted/30 hover:text-foreground aria-pressed:border-success-border aria-pressed:bg-success-subtle aria-pressed:text-success-text aria-pressed:hover:bg-success-muted aria-pressed:hover:text-success-text",
        className
      )}
    >
      <Check className="size-3.5" aria-hidden="true" />
      {resolved ? "Resolvida" : "Resolver"}
    </Button>
  );
}
