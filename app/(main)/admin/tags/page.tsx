export const dynamic = "force-dynamic";

import AdminBackLink from "@/components/admin/AdminBackLink";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import AdminTagsClient from "./AdminTagsClient";
import prisma from "@/prisma/client";

export default async function AdminTagsPage() {
  const groups = await prisma.tagGroup.findMany({
    orderBy: { order: "asc" },
    include: {
      tags: {
        orderBy: [{ order: "asc" }, { name: "asc" }],
        include: { _count: { select: { songs: { where: { isDeleted: false } } } } },
      },
    },
  });

  return (
    <>
      <PageTitleBlock title="Tags" backLink={<AdminBackLink />} />
      <Main>
        <div className="max-w-2xl">
          <AdminTagsClient initialGroups={groups} />
        </div>
      </Main>
    </>
  );
}
