import { getLiveUserAuth } from "@/lib/auth-guard";
import { getInbox, hasInbox } from "@/lib/inbox-server";
import { NextResponse } from "next/server";

// Central única de notificações (item "Notificações" da barra): conversas de que a pessoa participa e, para o Admin,
// as notificações dele. Quem não usa nenhuma das duas recebe a lista vazia (o item nem aparece para essa pessoa).
export async function GET() {
  const live = await getLiveUserAuth();
  if (!live.authenticated) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasInbox(live.roles)) return NextResponse.json({ conversations: [], admin: null, unreadCount: 0 });
  return NextResponse.json(await getInbox(live.userId, live.roles));
}
