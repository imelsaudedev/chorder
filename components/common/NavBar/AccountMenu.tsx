"use client";

import { ThemeOptions } from "@/components/common/Theme/ThemeOptions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ASSIGNABLE_ROLES } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { UserRole } from "@prisma/client";
import { Bell, Check, ChevronDown, Eye, Loader2, LogOut, MessageCircleHeart, RotateCcw, User as UserIcon } from "lucide-react";
import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MENU_BAND_CLASS, MENU_ROW_CLASS, MENU_SECTION_CLASS, MenuShell, MenuVariant } from "./MenuShell";

export type AccountMenuProps = {
  variant: MenuVariant;
  user: { name?: string | null; email?: string | null; image?: string | null };
  isAdmin?: boolean;
  isRealAdmin?: boolean;
  activeRoles?: UserRole[];
  isPreviewing?: boolean;
  /** Cadastros novos ainda não vistos (só Admin). */
  unseenCount?: number;
  onSignOut?: () => Promise<void>;
  onApplyRolePreview?: (roles: UserRole[] | null) => Promise<void>;
};

export function getInitials(name?: string | null, email?: string | null): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length > 0) {
    return parts.slice(0, 2).map((n) => n[0]).join("").toUpperCase();
  }
  const emailTrimmed = email?.trim();
  return emailTrimmed ? emailTrimmed.slice(0, 2).toUpperCase() : "?";
}

function sameRoles(a: readonly UserRole[], b: readonly UserRole[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((r) => setB.has(r));
}

/** "Conta": identidade, perfil, notificações (Admin), feedback, tema, simulação de perfis (Admin real) e Sair. */
export default function AccountMenu({
  variant,
  user,
  isAdmin = false,
  isRealAdmin = false,
  activeRoles = [],
  isPreviewing = false,
  unseenCount = 0,
  onSignOut,
  onApplyRolePreview,
}: AccountMenuProps) {
  const t = useTranslations("Auth");
  const m = useTranslations("Messages");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(activeRoles);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setSelectedRoles(activeRoles);
  }, [activeRoles]);

  const roleLabels: Record<(typeof ASSIGNABLE_ROLES)[number], string> = {
    ADMIN: t("roleAdmin"),
    WORSHIP: t("roleWorship"),
    MEDIA: t("roleMedia"),
  };

  const toggleRole = (role: (typeof ASSIGNABLE_ROLES)[number]) =>
    setSelectedRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));

  const applyPreview = async (roles: UserRole[] | null) => {
    if (isUpdatingPreview) return;
    setIsUpdatingPreview(true);
    try {
      if (onApplyRolePreview) {
        await onApplyRolePreview(roles);
      } else {
        const res = await fetch("/api/admin/role-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roles }),
        });
        if (!res.ok) throw new Error("Failed to update role preview");
        window.location.reload();
      }
    } catch {
      toast.error(t("rolePreviewError"));
      setIsUpdatingPreview(false);
    }
  };

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      if (onSignOut) await onSignOut();
      else await signOut({ callbackUrl: "/login" });
    } catch {
      setIsSigningOut(false);
    }
  };

  const hasSelectionChanged = !sameRoles(selectedRoles, activeRoles);
  const initials = getInitials(user.name, user.email);
  const showDot = isAdmin && unseenCount > 0;

  return (
    <MenuShell
      variant={variant}
      label={m("account")}
      trigger={
        <>
          <span className="relative">
            <Avatar
              className={cn("size-6 ring-2", isPreviewing ? "ring-warning-border" : "ring-transparent")}
            >
              <AvatarImage src={user.image ?? undefined} alt="" />
              <AvatarFallback className="bg-secondary text-secondary-foreground text-[10px] font-display font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            {showDot && (
              <span
                data-testid="account-unseen-dot"
                className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border border-background bg-danger-text"
              />
            )}
          </span>
          <span className="text-xs">{m("account")}</span>
        </>
      }
    >
      {(close) => (
        <>
          {(user.name || user.email) && (
            <div className="flex items-center gap-3 px-5 pb-4 pt-5">
              <Avatar className="size-10">
                <AvatarImage src={user.image ?? undefined} alt="" />
                <AvatarFallback className="bg-secondary text-secondary-foreground text-xs font-display font-semibold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                {user.name && <p className="truncate text-sm font-semibold">{user.name}</p>}
                {user.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
              </div>
            </div>
          )}

          <div className={MENU_BAND_CLASS}>
          <div className={MENU_SECTION_CLASS}>
          <Link href="/profile" onClick={close} className={MENU_ROW_CLASS}>
            <UserIcon size={20} aria-hidden className="text-muted-foreground" />
            {t("myProfile")}
          </Link>
          {isAdmin && (
            <Link href="/admin/users?filter=unseen" onClick={close} className={MENU_ROW_CLASS}>
              <Bell size={20} aria-hidden className="text-muted-foreground" />
              <span className="flex-1">{m("notifications")}</span>
              {unseenCount > 0 && (
                <span className="rounded-full bg-danger-subtle px-2 py-0.5 text-xs font-semibold text-danger-text">
                  {m("newCount", { count: unseenCount })}
                </span>
              )}
            </Link>
          )}
          <Link href="/feedback" onClick={close} className={MENU_ROW_CLASS}>
            <MessageCircleHeart size={20} aria-hidden className="text-muted-foreground" />
            {m("sendFeedback")}
          </Link>
          {isRealAdmin && (
            <Collapsible open={previewOpen} onOpenChange={setPreviewOpen}>
              <CollapsibleTrigger className={cn(MENU_ROW_CLASS, "group")}>
                <Eye size={20} aria-hidden className="text-muted-foreground" />
                <span className="flex-1">{t("rolePreviewTitle")}</span>
                <ChevronDown
                  size={16}
                  aria-hidden
                  className="text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="flex flex-col gap-1 pb-1 pl-2 pr-2">
                {ASSIGNABLE_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    role="checkbox"
                    aria-checked={selectedRoles.includes(role)}
                    disabled={isUpdatingPreview}
                    onClick={() => toggleRole(role)}
                    className="flex h-11 items-center gap-3 rounded-md px-2 text-left text-sm cursor-pointer hover:bg-surface-muted sm:h-9"
                  >
                    <span className="flex size-4 items-center justify-center rounded border border-border-strong">
                      {selectedRoles.includes(role) && <Check size={12} aria-hidden />}
                    </span>
                    {roleLabels[role]}
                  </button>
                ))}
                {selectedRoles.length === 0 && (
                  <p className="px-2 text-[11px] text-muted-foreground">{t("rolePreviewUserHint")}</p>
                )}
                <div className="mx-2 mt-1 flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 flex-1 text-xs"
                    disabled={isUpdatingPreview || (!hasSelectionChanged && isPreviewing)}
                    onClick={() => applyPreview(selectedRoles)}
                  >
                    {isUpdatingPreview ? <Loader2 className="size-3.5 animate-spin" /> : t("rolePreviewApply")}
                  </Button>
                  {isPreviewing && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2 text-xs"
                      disabled={isUpdatingPreview}
                      aria-label={t("rolePreviewReset")}
                      title={t("rolePreviewReset")}
                      onClick={() => applyPreview(null)}
                    >
                      <RotateCcw className="size-3.5" />
                    </Button>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
          </div>

          <div className={cn(MENU_SECTION_CLASS, "px-5 py-3")}>
            <ThemeOptions />
          </div>

          </div>

          <div className={MENU_SECTION_CLASS}>
            <button
              type="button"
              disabled={isSigningOut}
              onClick={handleSignOut}
              className={cn(MENU_ROW_CLASS, "text-danger-text hover:bg-danger-subtle")}
            >
              <LogOut size={20} aria-hidden />
              {t("logout")}
            </button>
          </div>
        </>
      )}
    </MenuShell>
  );
}
