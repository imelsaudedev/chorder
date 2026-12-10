import { ViewerProvider } from "@/components/auth/ViewerProvider";
import { getCurrentPerson } from "@/lib/current-person";
import NavBar from "@/components/common/NavBar";
import { getAccountNavs } from "@/components/common/UserNav";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import { hasInbox } from "@/lib/inbox-server";
import ContentWrapper from "./ContentWrapper";
import { UnitTypesProvider } from "@/components/service/ServicePlanEditor/UnitTypesProvider";
import { itemTypeColorCss } from "@/lib/item-type-settings";
import { getItemTypeSettings } from "@/lib/item-type-settings-server";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [live, person, account, itemTypes] = await Promise.all([
    getLiveUserAuth(),
    getCurrentPerson(),
    getAccountNavs(),
    getItemTypeSettings(),
  ]);
  // Cores dos tipos de item ajustadas no Admin: sobrepõem só os tokens que mudaram.
  // O CSS sai só de números e nomes fixos do código (lib/item-type-settings.ts).
  const itemTypeCss = itemTypeColorCss(itemTypes);
  const isAuthenticated = live.authenticated;
  const isAdmin = canAccessAdmin(live.roles);

  return (
    <ViewerProvider authenticated={isAuthenticated} roles={live.roles} person={person}>
      <UnitTypesProvider settings={itemTypes}>
      {itemTypeCss && <style dangerouslySetInnerHTML={{ __html: itemTypeCss }} />}
      <TooltipProvider>
        <div className="max-w-100vw flex">
          <div className="stage-mode-hidden">
            <NavBar
              accountSidebar={account.sidebar}
              accountBottom={account.bottom}
              isAuthenticated={isAuthenticated}
              isAdmin={isAdmin}
              showNotifications={isAuthenticated && hasInbox(live.roles)}
            />
          </div>
          <ContentWrapper>{children}</ContentWrapper>
        </div>
      </TooltipProvider>
      </UnitTypesProvider>
    </ViewerProvider>
  );
}
