/**
 * Distância dos botões flutuantes ao rodapé. Um só lugar para a conta: sobem acima da barra de
 * navegação do celular (abaixo de `sm`, só nas listas) e da barra de mídia.
 */
export function floatingBottom(mediaBarOpen: boolean, { bottomNav = true }: { bottomNav?: boolean } = {}) {
  if (bottomNav) return mediaBarOpen ? "bottom-44 sm:bottom-28" : "bottom-24 sm:bottom-8";
  return mediaBarOpen ? "bottom-24 sm:bottom-28" : "bottom-4 sm:bottom-8";
}
