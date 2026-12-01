"use client";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import ServiceConfig from "./ServiceHeader/ServiceConfig";

// No celular só o ícone (quadrado); a partir de sm, ícone + rótulo.
const RESPONSIVE = "max-sm:w-9 max-sm:px-0 max-sm:has-[>svg]:px-0";

/** Ações da aba Cifras, na linha do toggle (Editar e Holyrics ficam no cabeçalho). */
export default function ServiceActionsBar() {
  return <ConfigButton />;
}

function ConfigButton() {
  const t = useTranslations("Messages");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="soft" aria-label={t("layout")} className={RESPONSIVE}>
          <SlidersHorizontal aria-hidden="true" />
          <span className="hidden sm:inline">{t("layout")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end">
        <ServiceConfig />
      </PopoverContent>
    </Popover>
  );
}
