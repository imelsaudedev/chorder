export const dynamic = "force-dynamic";

import AdminBackLink from "@/components/admin/AdminBackLink";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import MediaFunctionsClient from "@/components/media/MediaFunctionsClient";
import { withPreferredPeople } from "@/lib/media-functions";
import prisma from "@/prisma/client";


export default async function MediaFunctionsPage() {
  const functions = await withPreferredPeople(await prisma.mediaFunction.findMany({ orderBy: { order: "asc" } }));
  return (
    <>
      <PageTitleBlock title="Funções da mídia" backLink={<AdminBackLink />} />
      <Main>
        <div className="max-w-2xl">
          <MediaFunctionsClient initialFunctions={functions} />
        </div>
      </Main>
    </>
  );
}
