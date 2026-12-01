export const dynamic = "force-dynamic";

import AdminBackLink from "@/components/admin/AdminBackLink";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { getUnseenNewUserIdsForAdmin } from "@/lib/notifications";
import { canAccessAdmin } from "@/lib/permissions";
import prisma from "@/prisma/client";
import { getTranslations } from "next-intl/server";
import UsersAdminClient, {
  type AdminUserFilter,
  type AdminUserRow,
} from "./UsersAdminClient";

function parseInitialFilter(raw?: string): AdminUserFilter {
  if (raw === "unseen" || raw === "no-roles") return raw;
  return "all";
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams?: Promise<{ filter?: string }>;
}) {
  const [t, live, resolvedSearchParams, users] = await Promise.all([
    getTranslations("AdminUsers"),
    getLiveUserAuth(),
    searchParams ? searchParams : Promise.resolve<{ filter?: string }>({}),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        roles: true,
        emailVerified: true,
        createdAt: true,
        accounts: {
          select: {
            provider: true,
          },
        },
      },
    }),
  ]);

  const unseenUserIds = live.authenticated
    ? await getUnseenNewUserIdsForAdmin(live.userId)
    : [];

  const mappedUsers: AdminUserRow[] = users.map((u) => {
    const providers = Array.from(new Set(u.accounts.map((a) => a.provider)));
    if (providers.length === 0 && u.emailVerified) {
      providers.push("resend");
    }
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      image: u.image,
      roles: u.roles,
      providers,
      createdAt: u.createdAt.toISOString(),
    };
  });

  return (
    <>
      <PageTitleBlock title={t("title")} backLink={<AdminBackLink />} />
      <Main>
        <UsersAdminClient
          users={mappedUsers}
          currentUserId={live.userId}
          canManageRoles={canAccessAdmin(live.roles)}
          unseenUserIds={unseenUserIds}
          initialFilter={parseInitialFilter(resolvedSearchParams.filter)}
        />
      </Main>
    </>
  );
}
