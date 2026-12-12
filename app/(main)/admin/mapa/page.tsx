export const dynamic = "force-dynamic";

import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import { getAdminSongsMapData } from "@/lib/song-map";
import { getTranslations } from "next-intl/server";
import SongsMapClient from "./SongsMapClient";

export default async function AdminSongsMapPage() {
  const [t, initialData] = await Promise.all([
    getTranslations("AdminSongsMap"),
    getAdminSongsMapData(15, { dims: 3 }),
  ]);

  return (
    <>
      <PageTitleBlock title={t("title")} />
      <Main>
        <SongsMapClient initialData={initialData} />
      </Main>
    </>
  );
}
