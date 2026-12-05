export const dynamic = "force-dynamic";

import AdminBackLink from "@/components/admin/AdminBackLink";
import ItemTypesClient from "@/components/admin/ItemTypesClient";
import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import { getItemTypeSettings } from "@/lib/item-type-settings-server";

// O acesso (só Admin) é checado em app/(main)/admin/layout.tsx.
export default async function ItemTypesPage() {
  const settings = await getItemTypeSettings();
  return (
    <>
      <PageTitleBlock title="Tipos de item" backLink={<AdminBackLink />} />
      <Main>
        <div className="max-w-3xl">
          <ItemTypesClient initial={settings} />
        </div>
      </Main>
    </>
  );
}
