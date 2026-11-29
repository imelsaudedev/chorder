export const dynamic = "force-dynamic";

import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import { getSongEmbeddingsStatus } from "@/lib/song-embeddings";
import { getTranslations } from "next-intl/server";
import EmbeddingsAdminClient from "./EmbeddingsAdminClient";

export default async function AdminEmbeddingsPage() {
  const [t, status] = await Promise.all([
    getTranslations("AdminEmbeddings"),
    getSongEmbeddingsStatus(),
  ]);

  return (
    <>
      <PageTitleBlock title={t("title")} />
      <Main>
        <EmbeddingsAdminClient initialStatus={status} />
      </Main>
    </>
  );
}
