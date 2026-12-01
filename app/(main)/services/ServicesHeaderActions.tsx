"use client";

import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useNewService } from "./NewServiceProvider";

type ServicesHeaderActionsProps = {
  canManageChurch?: boolean;
};

/**
 * Ação do cabeçalho de Liturgias: Nova liturgia (na aba Comunitárias apenas para Louvor/Admin; na aba Pessoais para qualquer usuário logado).
 */
export default function ServicesHeaderActions({
  canManageChurch = false,
}: ServicesHeaderActionsProps) {
  const t = useTranslations("Messages");
  const { activeScope, openNewService, personalEmpty } = useNewService();

  // Lista pessoal vazia: o botão do próprio estado vazio é o único chamado para criar.
  const canCreateInCurrentTab =
    (activeScope === "PERSONAL" && !personalEmpty) || (activeScope === "CHURCH" && canManageChurch);

  return (
    <>
      {canCreateInCurrentTab && (
        <Button
          type="button"
          variant="secondary"
          className="max-sm:hidden"
          onClick={() => openNewService(activeScope)}
        >
          <Plus />
          {t("newService")}
        </Button>
      )}
    </>
  );
}
