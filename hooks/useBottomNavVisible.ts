"use client";

import { isEditPage, isListPage } from "@/lib/nav-routes";
import { usePathname } from "next/navigation";

// Mesmo critério do NavBar: barra inferior só existe nas páginas de lista
// (/songs, /services — não em detalhe nem edição) e só no mobile (isso a
// própria barra resolve via sm:hidden). Extraído aqui porque a barra de
// mídia (MediaPlayerBar), global, precisa saber se tem navegação por cima
// de que escapar, sem duplicar a lógica de rota em dois lugares.
export function useBottomNavVisible(): boolean {
  const pathname = usePathname();
  return isListPage(pathname) && !isEditPage(pathname);
}
