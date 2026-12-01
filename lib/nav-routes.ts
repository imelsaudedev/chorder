/**
 * Em que tipo de tela a pessoa está, para a navegação decidir o que mostrar. Vale para a barra
 * (`NavBar`), a margem do conteúdo (`ContentWrapper`) e a barra de mídia (`useBottomNavVisible`).
 */

/** Edição e criação: tela cheia, sem barra de navegação. */
export function isEditPage(pathname: string): boolean {
  const parts = pathname.split("/");
  return (
    pathname.includes("/edit") ||
    pathname.endsWith("/new") ||
    (pathname.startsWith("/admin/templates/") && parts.length > 3)
  );
}

/** Página de lista (/songs, /services, /admin...): é a única com a barra de baixo no celular. */
export function isListPage(pathname: string): boolean {
  return pathname.split("/").length === 2;
}

/** Tudo o que pertence ao Admin: marca o destino Admin na barra. */
export function isAdminArea(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}
