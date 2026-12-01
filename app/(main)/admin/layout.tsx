import AdminShell from "@/components/admin/AdminShell";
import AccessDeniedView from "@/components/auth/AccessDeniedView";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { getUnseenNewUserIdsForAdmin } from "@/lib/notifications";
import { canAccessAdmin } from "@/lib/permissions";
import { redirect } from "next/navigation";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const live = await getLiveUserAuth();
  if (!live.authenticated) {
    redirect("/login?callbackUrl=%2Fadmin");
  }
  if (!canAccessAdmin(live.roles)) {
    return <AccessDeniedView />;
  }
  const unseen = await getUnseenNewUserIdsForAdmin(live.userId);
  return <AdminShell newUsers={unseen.length}>{children}</AdminShell>;
}
