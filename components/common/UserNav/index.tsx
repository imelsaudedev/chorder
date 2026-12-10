import { auth } from "@/auth";
import AccountMenu from "@/components/common/NavBar/AccountMenu";
import GuestMenu from "@/components/common/NavBar/GuestMenu";
import { getLiveUserAuth } from "@/lib/auth-guard";
import { canAccessAdmin } from "@/lib/permissions";
import prisma from "@/prisma/client";

/**
 * Monta o menu final da barra (Conta para quem entrou, Mais para o visitante) nas duas
 * posições: lateral (desktop) e de baixo (celular). Os dados são buscados uma vez só.
 */
export async function getAccountNavs(): Promise<{ sidebar: React.ReactNode; bottom: React.ReactNode }> {
  const [session, live] = await Promise.all([auth(), getLiveUserAuth()]);
  if (!session?.user || !live.authenticated) {
    return { sidebar: <GuestMenu key="sidebar" variant="sidebar" />, bottom: <GuestMenu key="bottom" variant="bottom" /> };
  }

  const isAdmin = canAccessAdmin(live.roles);
  const dbUser = await prisma.user.findUnique({
    where: { id: live.userId },
    select: { name: true, email: true, image: true },
  });

  const props = {
    user: {
      name: dbUser?.name ?? session.user.name,
      email: dbUser?.email ?? session.user.email,
      image: dbUser?.image ?? session.user.image,
    },
    isAdmin,
    isRealAdmin: canAccessAdmin(live.realRoles),
    activeRoles: live.roles,
    isPreviewing: live.isPreviewing,
  };
  return {
    sidebar: <AccountMenu key="sidebar" variant="sidebar" {...props} />,
    bottom: <AccountMenu key="bottom" variant="bottom" {...props} />,
  };
}
