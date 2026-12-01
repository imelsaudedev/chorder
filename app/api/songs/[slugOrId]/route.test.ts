import type { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canEditSongs } from "@/lib/permissions";

const roles = vi.hoisted(() => ({ current: [] as UserRole[] }));
const updateSongInfo = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth-guard", () => {
  const requirePermission = async (check: (r: UserRole[]) => boolean) =>
    check(roles.current) ? { ok: true } : { ok: false, response: new Response(null, { status: 403 }) };
  return {
    requirePermission,
    requireAdmin: () => requirePermission((r) => r.includes("ADMIN")),
    requireSongEditor: () => requirePermission((r) => canEditSongs(r)),
  };
});
vi.mock("@/prisma/data", () => ({ updateSongInfo, archiveSong: vi.fn(), restoreSong: vi.fn(), retrieveSong: vi.fn() }));

import { PATCH } from "./route";

const patch = (body: object) =>
  PATCH(new NextRequest("http://localhost/api/songs/a", { method: "PATCH", body: JSON.stringify(body) }), {
    params: Promise.resolve({ slugOrId: "a" }),
  });

beforeEach(() => updateSongInfo.mockReset());

describe("PATCH /api/songs/[slugOrId] — vínculo com o Holyrics", () => {
  it("Mídia vincula e desvincula", async () => {
    roles.current = ["MEDIA"];
    expect((await patch({ holyricsId: "99" })).status).toBe(200);
    expect((await patch({ holyricsId: null })).status).toBe(200);
    expect(updateSongInfo).toHaveBeenLastCalledWith("a", { holyricsId: null });
  });

  it("Mídia não altera a música, nem junto com o vínculo", async () => {
    roles.current = ["MEDIA"];
    expect((await patch({ title: "Outro" })).status).toBe(403);
    expect((await patch({ holyricsId: "99", title: "Outro" })).status).toBe(403);
    expect(updateSongInfo).not.toHaveBeenCalled();
  });

  it("usuário sem perfil não vincula", async () => {
    roles.current = ["USER"];
    expect((await patch({ holyricsId: "99" })).status).toBe(403);
  });

  it("Louvor continua podendo", async () => {
    roles.current = ["WORSHIP"];
    expect((await patch({ holyricsId: "99" })).status).toBe(200);
  });
});
