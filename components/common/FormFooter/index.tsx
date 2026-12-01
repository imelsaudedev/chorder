import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

type FormFooterProps = {
  className?: string;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  cancelButton?: React.ReactNode;
  /** Ação secundária à esquerda do botão principal (ex.: "Salvar rascunho"). */
  secondaryAction?: React.ReactNode;
  /** Texto de estado à esquerda (ex.: "Não salvo"). */
  status?: React.ReactNode;
  onSave?: () => void;
};

export default function FormFooter({
  className,
  disabled = false,
  loading = false,
  label,
  cancelButton,
  secondaryAction,
  status,
  onSave,
}: FormFooterProps) {
  const t = useTranslations("Messages");

  return (
    <div className={cn("shrink-0 px-4 sm:px-6 lg:px-8 py-3 bg-background shadow-[0_-2px_8px_rgba(0,0,0,0.06)]", className)}>
      {status && (
        <div role="status" aria-live="polite" className="mb-2 text-xs text-muted-foreground sm:mb-0 sm:float-left sm:mt-2.5">
          {status}
        </div>
      )}
      <div
        className={`gap-2 sm:flex sm:justify-end ${
          cancelButton && !secondaryAction ? "grid grid-cols-2" : "flex flex-wrap justify-end"
        }`}
      >
        {cancelButton}
        {secondaryAction}
        <Button
          type={onSave ? "button" : "submit"}
          onClick={onSave}
          disabled={disabled || loading}
          variant="secondary"
          className="sm:min-w-40"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (label ?? t("save"))}
        </Button>
      </div>
    </div>
  );
}
