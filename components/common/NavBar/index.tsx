"use client";

import clsx from "clsx";
import { useBottomNavVisible } from "@/hooks/useBottomNavVisible";
import { isAdminArea, isEditPage } from "@/lib/nav-routes";
import { useInbox } from "@/components/inbox/useInbox";
import {
  Bell,
  ListMusic,
  LogIn,
  Music,
  Shield,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NavBarProps = {
  /** Menu final (Conta ou Mais) na barra lateral e na de baixo. */
  accountSidebar?: React.ReactNode;
  accountBottom?: React.ReactNode;
  isAuthenticated?: boolean;
  isAdmin?: boolean;
  /** Item "Notificações" (central única): para quem conversa nas liturgias ou é Admin. */
  showNotifications?: boolean;
};

export default function NavBar({
  accountSidebar,
  accountBottom,
  isAuthenticated = true,
  isAdmin = false,
  showNotifications = false,
}: NavBarProps) {
  const t = useTranslations("Messages");
  const pathname = usePathname();
  const pathParts = pathname.split("/");
  const currentPage = pathParts[1];
  const bottomNavVisible = useBottomNavVisible();

  if (isEditPage(pathname)) return null;

  const items = (
    <>
      {/* Visitante não tem liturgias para ver: o item some, em vez de aparecer apagado. */}
      {isAuthenticated && (
        <NavItem
          href="/services"
          icon={<ListMusic size={24} />}
          label={t("services")}
          active={currentPage === "services"}
        />
      )}
      <NavItem
        href="/songs"
        icon={<Music size={24} />}
        label={t("songs")}
        active={currentPage === "songs"}
      />
      {showNotifications && <NotificationsNavItem label={t("notifications")} active={currentPage === "notifications"} />}
      {isAdmin && (
        <NavItem
          href="/admin"
          icon={<Shield size={24} />}
          label={t("admin")}
          active={isAdminArea(pathname)}
        />
      )}
    </>
  );

  const signInItem = !isAuthenticated && (
    <NavItem
      href="/login"
      icon={<LogIn size={22} />}
      label={t("signIn")}
      active={currentPage === "login"}
    />
  );

  return (
    <>
      {/* Sidebar — sempre visível em sm+ nas listas, só em lg+ nas views */}
      <nav
        className={clsx(
          "flex-col fixed left-0 top-0 h-full w-20 bg-surface-subtle border-r border-border",
          bottomNavVisible ? "hidden sm:flex" : "hidden lg:flex"
        )}
      >
        <div className="flex flex-col items-center pt-6 sm:pt-8 gap-6 grow">
          {items}
        </div>
        <div className="mt-auto flex flex-col items-center pb-6 gap-4">
          {signInItem}
          {accountSidebar}
        </div>
      </nav>

      {/* Bottom nav — só nas páginas de lista e só no mobile */}
      {bottomNavVisible && (
        <nav className="sm:hidden fixed bottom-0 left-0 w-full z-40 bg-background/80 backdrop-blur-lg shadow-md border-t border-border/50">
          <div className="flex justify-around py-3 items-center">
            {items}
            {signInItem}
            {accountBottom}
          </div>
        </nav>
      )}
    </>
  );
}

type NavItemProps = {
  href: string;
  icon: JSX.Element;
  label: string;
  active: boolean;
  /** Número de novidades sobre o ícone (0 some). */
  badge?: number;
};

/** "Notificações": número de conversas com resposta nova e de notificações do Admin não lidas. */
function NotificationsNavItem({ label, active }: { label: string; active: boolean }) {
  const { unreadCount } = useInbox();
  return <NavItem href="/notifications" icon={<Bell size={24} />} label={label} active={active} badge={unreadCount} />;
}

function NavItem({ href, icon, label, active, badge = 0 }: NavItemProps) {
  return (
    <Link
      href={href}
      aria-label={badge > 0 ? `${label}, ${badge} ${badge === 1 ? "nova" : "novas"}` : undefined}
      className={`flex flex-col items-center text-sm ${
        active ? "text-secondary font-semibold" : "text-muted-foreground"
      }`}
    >
      <span className="relative">
        {icon}
        {badge > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-2.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-background bg-secondary px-1 text-[10px] leading-none font-semibold text-secondary-foreground"
          >
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </span>
      <span className="text-xs">{label}</span>
    </Link>
  );
}
