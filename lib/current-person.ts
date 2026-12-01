import { auth } from "@/auth";
import prisma from "@/prisma/client";

/** Quem está usando o app, no formato das listas de pessoas (id, nome e foto; nunca o e-mail). */
export type CurrentPerson = { id: string; name: string; image: string | null };

/**
 * A pessoa logada, com o nome gravado na conta (ou o do login, se a conta ainda não tem nome).
 * Nulo sem login ou sem nome nenhum: não há como mostrar quem é.
 *
 * Conta sem foto no banco mas com foto no login (sessão do Google): grava a do login. A barra de
 * navegação já cai para a foto da sessão, mas as listas (dirigentes, cabeçalho) leem só do banco, e
 * a pessoa aparecia nelas sem foto. Uma foto já gravada nunca é trocada aqui (vale a de /profile).
 */
export async function getCurrentPerson(): Promise<CurrentPerson | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, select: { name: true, image: true } });
  const name = (user?.name ?? session.user?.name)?.trim();
  const sessionImage = session.user?.image?.trim() || null;
  if (user && !user.image && sessionImage) {
    await prisma.user.updateMany({ where: { id, image: null }, data: { image: sessionImage } }).catch(() => {});
  }
  return name ? { id, name, image: user?.image ?? sessionImage } : null;
}
