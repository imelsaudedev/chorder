export const dynamic = "force-dynamic";

import AdminDesktopRedirect from "@/components/admin/AdminDesktopRedirect";
import AdminHub from "@/components/admin/AdminHub";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { getUnseenNewUserIdsForAdmin } from "@/lib/notifications";

export const metadata = { title: "Admin" };

/** Tela inicial do Admin (o acesso é checado no layout): leva a todas as seções. */
export default async function AdminPage() {
  const live = await getLiveUserAuth();
  const unseen = live.authenticated ? await getUnseenNewUserIdsForAdmin(live.userId) : [];

  return (
    <>
      <AdminDesktopRedirect to="/admin/users" />
      {/* No desktop a coluna de seções faz o papel da tela inicial */}
      <div className="lg:hidden">
        <PageTitleBlock title="Admin" />
        <Main>
          <AdminHub newUsers={unseen.length} />
        </Main>
      </div>
    </>
  );
}
