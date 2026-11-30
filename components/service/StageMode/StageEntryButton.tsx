import { floatingBottom } from "@/components/common/floatingBottom";
import { Button } from "@/components/ui/button";
import { useMediaBarOpen } from "@/hooks/useMediaBarOpen";
import { Maximize } from "lucide-react";

/** Botão "Modo Palco", centralizado embaixo; sobe acima da barra de mídia (vídeo ou áudio). */
export default function StageEntryButton({ onClick }: { onClick: () => void }) {
  const isMediaOpen = useMediaBarOpen();
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center transition-[bottom] ${floatingBottom(isMediaOpen, { bottomNav: false })}`}
    >
      <Button
        // secondary = o azul de base do sistema (--secondary).
        variant="secondary"
        size="float-label"
        aria-label="Entrar no Modo Palco"
        onClick={onClick}
        className="pointer-events-auto"
      >
        <Maximize />
        Modo Palco
      </Button>
    </div>
  );
}
