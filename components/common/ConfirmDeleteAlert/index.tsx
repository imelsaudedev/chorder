import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { useCallback } from "react";

type ConfirmDeleteAlertProps = {
  alertTitle: string;
  alertDescription: string;
  onDelete: () => void;
};

export default function ConfirmDeleteAlert({
  alertTitle,
  alertDescription,
  onDelete,
}: ConfirmDeleteAlertProps) {
  const t = useTranslations("Messages");

  const handleDelete = useCallback(() => {
    onDelete();
  }, [onDelete]);

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{alertTitle}</AlertDialogTitle>
        <AlertDialogDescription>{alertDescription}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
        {/* Sem `asChild`: assim o `destructive` substitui o preto padrão da ação em vez de disputar com ele. */}
        <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={handleDelete}>
          {t("delete")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
