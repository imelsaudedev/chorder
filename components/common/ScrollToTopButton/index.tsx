"use client";

import { floatingBottom } from "@/components/common/floatingBottom";
import { Button } from "@/components/ui/button";
import { useMediaBarOpen } from "@/hooks/useMediaBarOpen";
import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

type ScrollToTopButtonProps = {
  scrollThreshold?: number;
};

export default function ScrollToTopButton({
  scrollThreshold = 100,
}: ScrollToTopButtonProps) {
  const [isVisible, setIsVisible] = useState(scrollThreshold <= 0); // Estado para controlar a visibilidade do botão
  const t = useTranslations("Messages");
  const mediaBarOpen = useMediaBarOpen();

  // Função para verificar a posição do scroll
  const handleScroll = useCallback(() => {
    if (window.scrollY > scrollThreshold) {
      setIsVisible(true); // Mostra o botão se o scroll for maior que scrollThreshold px
    } else {
      setIsVisible(false); // Oculta o botão se o scroll for menor ou igual a scrollThreshold px
    }
  }, [scrollThreshold]);

  // Adiciona o listener de scroll ao montar o componente
  useEffect(() => {
    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll); // Remove o listener ao desmontar o componente
    };
  }, [handleScroll]);

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  return (
    <Button
      type="button"
      variant="floating-subtle"
      size="float-sm"
      aria-label={t("scrollToTop")}
      title={t("scrollToTop")}
      // À esquerda do conteúdo (`--content-left` é a largura da barra lateral, ver ContentWrapper);
      // `mb-0.5` centraliza com o `+` de 48px do outro lado.
      className={`fixed z-40 mb-0.5 [@media(max-height:500px)]:mb-0 left-[calc(var(--content-left,0px)+1rem)] sm:left-[calc(var(--content-left,0px)+2rem)] transition-[opacity,bottom,translate,scale] duration-(--motion-appear) ease-motion-spring ${floatingBottom(mediaBarOpen)} ${
        isVisible
          ? "opacity-100 cursor-pointer"
          : "translate-y-4 opacity-0 pointer-events-none"
      }`}
      onClick={scrollToTop}
    >
      <ArrowUp />
    </Button>
  );
}
