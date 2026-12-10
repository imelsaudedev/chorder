import Main from "@/components/common/Main";
import PageTitleBlock from "@/components/common/PageTitleBlock";
import InboxList from "@/components/inbox/InboxList";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Notificações" };

/** Central única de notificações: conversas de que a pessoa participa, em todas as liturgias, e as do Admin. */
export default async function NotificationsPage() {
  const live = await getLiveUserAuth();
  if (!live.authenticated) redirect("/login?callbackUrl=%2Fnotifications");
  return (
    <>
      <PageTitleBlock title="Notificações" />
      <Main>
        <div className="max-w-2xl">
          <InboxList />
        </div>
      </Main>
    </>
  );
}
