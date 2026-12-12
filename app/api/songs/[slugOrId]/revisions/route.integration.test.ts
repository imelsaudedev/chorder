import { POST as updateArrangementRoute } from "@/app/api/arrangements/[arrangementId]/route";
import { PATCH as patchSongRoute } from "@/app/api/songs/[slugOrId]/route";
import { GET as listRevisionsRoute } from "@/app/api/songs/[slugOrId]/revisions/route";
import { GET as getRevisionRoute } from "@/app/api/songs/[slugOrId]/revisions/[revisionId]/route";
import { POST as restoreRevisionRoute } from "@/app/api/songs/[slugOrId]/revisions/[revisionId]/restore/route";
import { canAccessAdmin, canEditSongs } from "@/lib/permissions";
import prisma from "@/prisma/client";
import type { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetLiveUserAuth } = vi.hoisted(() => ({
  mockGetLiveUserAuth: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => {
  const guardWith = async (check: (roles: readonly UserRole[]) => boolean) => {
    const live = await mockGetLiveUserAuth();
    if (!live?.authenticated) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      };
    }
    if (!check(live.roles)) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      };
    }
    return { ok: true, userId: live.userId, roles: live.roles };
  };
  return {
    getLiveUserAuth: mockGetLiveUserAuth,
    requireAdmin: () => guardWith(canAccessAdmin),
    requireSongEditor: () => guardWith(canEditSongs),
    requirePermission: (check: (roles: readonly UserRole[]) => boolean) =>
      guardWith(check),
  };
});

describe("Song version history integration", () => {
  const slug = "song-revision-test-1";
  let songId = 0;
  let catalogArrId = 0;
  let serviceArrId = 0;
  let tagGroupId = 0;
  let tag1Id = 0;
  let tag2Id = 0;

  const cleanup = async () => {
    await prisma.songArrangement.deleteMany({ where: { song: { slug } } });
    await prisma.song.deleteMany({ where: { slug } });
    await prisma.tag.deleteMany({ where: { group: { name: "RevTestGroup" } } });
    await prisma.tagGroup.deleteMany({ where: { name: "RevTestGroup" } });
  };

  beforeEach(async () => {
    mockGetLiveUserAuth.mockReset();

    await cleanup();

    const group = await prisma.tagGroup.create({
      data: { name: "RevTestGroup", selection: "MULTI" },
    });
    tagGroupId = group.id;
    const t1 = await prisma.tag.create({
      data: { name: "RevTag1", tagGroupId: group.id },
    });
    const t2 = await prisma.tag.create({
      data: { name: "RevTag2", tagGroupId: group.id },
    });
    tag1Id = t1.id;
    tag2Id = t2.id;

    const song = await prisma.song.create({
      data: {
        title: "Título Original",
        artist: "Autor Original",
        slug,
        lyrics: "Letra original",
        tags: { connect: [{ id: tag1Id }] },
      },
    });
    songId = song.id;

    const catalogArr = await prisma.songArrangement.create({
      data: {
        songId,
        key: "G",
        name: "Padrão",
        isDefault: true,
        isServiceArrangement: false,
        units: {
          create: [
            {
              uid: "stable-uid-1",
              type: "VERSE",
              content: "[G]Verso original",
              order: 1,
              repeatCount: 1,
            },
          ],
        },
      },
    });
    catalogArrId = catalogArr.id;

    const serviceArr = await prisma.songArrangement.create({
      data: {
        songId,
        originalArrangementId: catalogArr.id,
        key: "A",
        name: "Cópia Culto",
        isDefault: false,
        isServiceArrangement: true,
        units: {
          create: [
            {
              uid: "service-uid-1",
              type: "VERSE",
              content: "[A]Cópia só do culto",
              order: 1,
              repeatCount: 1,
            },
          ],
        },
      },
    });
    serviceArrId = serviceArr.id;
  });

  afterAll(async () => {
    await cleanup();
  });

  it("restricts revision listing and restore to ADMIN users only (401/403)", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: false,
      userId: null,
      roles: [],
      realRoles: [],
      isPreviewing: false,
    });

    const unauthRes = await listRevisionsRoute(
      new NextRequest(`http://localhost:3000/api/songs/${slug}/revisions`),
      { params: Promise.resolve({ slugOrId: slug }) }
    );
    expect(unauthRes.status).toBe(401);

    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-worship",
      roles: ["WORSHIP"],
      realRoles: ["WORSHIP"],
      isPreviewing: false,
    });

    const worshipRes = await listRevisionsRoute(
      new NextRequest(`http://localhost:3000/api/songs/${slug}/revisions`),
      { params: Promise.resolve({ slugOrId: slug }) }
    );
    expect(worshipRes.status).toBe(403);
  });

  it("captures initial v1 retroactively on first edit, ignores service copies, and restores v1 safely", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-admin",
      roles: ["ADMIN"],
      realRoles: ["ADMIN"],
      isPreviewing: false,
    });

    // 1. Edit song info (retroactively captures v1 + creates v2)
    const patchRes = await patchSongRoute(
      new NextRequest(`http://localhost:3000/api/songs/${slug}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: "Título Editado",
          artist: "Autor Editado",
          tagIds: [tag2Id],
        }),
      }),
      { params: Promise.resolve({ slugOrId: slug }) }
    );
    expect(patchRes.status).toBe(200);

    // 2. Edit catalog arrangement (creates v3)
    const editArrRes = await updateArrangementRoute(
      new NextRequest(`http://localhost:3000/api/arrangements/${catalogArrId}`, {
        method: "POST",
        body: JSON.stringify({
          id: catalogArrId,
          originalArrangementId: null,
          key: "A",
          name: "Padrão",
          isDefault: true,
          isDeleted: false,
          isServiceArrangement: false,
          youtubeUrl: null,
          audios: [],
          song: {
            id: songId,
            title: "Título Editado",
            artist: "Autor Editado",
            slug,
            lyrics: "Verso estragado",
            isDeleted: false,
          },
          units: [
            {
              uid: "stable-uid-1",
              type: "VERSE",
              content: "[A]Verso estragado",
              order: 1,
              notes: null,
              repeatCount: 1,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ arrangementId: String(catalogArrId) }) }
    );
    expect(editArrRes.status).toBe(200);

    // 3. Edit service copy arrangement — must NOT create a catalog revision
    const editServiceCopyRes = await updateArrangementRoute(
      new NextRequest(`http://localhost:3000/api/arrangements/${serviceArrId}`, {
        method: "POST",
        body: JSON.stringify({
          id: serviceArrId,
          originalArrangementId: catalogArrId,
          key: "B",
          name: "Cópia Culto",
          isDefault: false,
          isDeleted: false,
          isServiceArrangement: true,
          youtubeUrl: null,
          audios: [],
          song: {
            id: songId,
            title: "Título Editado",
            artist: "Autor Editado",
            slug,
            lyrics: "Verso estragado",
            isDeleted: false,
          },
          units: [
            {
              uid: "service-uid-1",
              type: "VERSE",
              content: "[B]Alterado no culto",
              order: 1,
              notes: null,
              repeatCount: 1,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ arrangementId: String(serviceArrId) }) }
    );
    expect(editServiceCopyRes.status).toBe(200);

    // List revisions: should have v3, v2, v1
    const listRes = await listRevisionsRoute(
      new NextRequest(`http://localhost:3000/api/songs/${slug}/revisions`),
      { params: Promise.resolve({ slugOrId: slug }) }
    );
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.revisions.map((r: { version: number }) => r.version)).toEqual([
      3, 2, 1,
    ]);
    const v1 = listData.revisions.find(
      (r: { version: number }) => r.version === 1
    );
    expect(v1.action).toBe("initial");

    // Fetch v1 detail + diff against current
    const detailRes = await getRevisionRoute(
      new NextRequest(
        `http://localhost:3000/api/songs/${slug}/revisions/${v1.id}`
      ),
      {
        params: Promise.resolve({
          slugOrId: slug,
          revisionId: String(v1.id),
        }),
      }
    );
    expect(detailRes.status).toBe(200);
    const detailData = await detailRes.json();
    expect(detailData.diffAgainstCurrent.hasChanges).toBe(true);

    // Restore v1
    const restoreRes = await restoreRevisionRoute(
      new NextRequest(
        `http://localhost:3000/api/songs/${slug}/revisions/${v1.id}/restore`,
        { method: "POST" }
      ),
      {
        params: Promise.resolve({
          slugOrId: slug,
          revisionId: String(v1.id),
        }),
      }
    );
    expect(restoreRes.status).toBe(200);
    const restoreData = await restoreRes.json();
    expect(restoreData.restoredFromVersion).toBe(1);
    expect(restoreData.newVersion).toBe(4);
    expect(restoreData.activeArrangementIds).toEqual([catalogArrId]);
    expect(restoreData.defaultArrangementId).toBe(catalogArrId);

    // Verify DB state was restored to v1 and service copy was untouched
    const restoredSong = await prisma.song.findUnique({
      where: { id: songId },
      include: {
        tags: true,
        arrangements: { include: { units: true } },
      },
    });
    expect(restoredSong?.title).toBe("Título Original");
    expect(restoredSong?.artist).toBe("Autor Original");
    expect(restoredSong?.isDeleted).toBe(false);
    expect(restoredSong?.tags.map((t) => t.id)).toEqual([tag1Id]);

    const restoredCatalogArr = restoredSong?.arrangements.find(
      (a) => a.id === catalogArrId
    );
    expect(restoredCatalogArr?.key).toBe("G");
    expect(restoredCatalogArr?.isDefault).toBe(true);
    expect(restoredCatalogArr?.units[0]?.content).toBe("[G]Verso original");
    expect(restoredCatalogArr?.units[0]?.uid).toBe("stable-uid-1");
    expect(restoredCatalogArr?.units[0]?.order).toBe(1);

    const untouchedServiceArr = restoredSong?.arrangements.find(
      (a) => a.id === serviceArrId
    );
    expect(untouchedServiceArr?.isDeleted).toBe(false);
    expect(untouchedServiceArr?.key).toBe("B");
  });

  it("rejects malformed snapshots with 422 and un-archives song on valid restore", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-admin",
      roles: ["ADMIN"],
      realRoles: ["ADMIN"],
      isPreviewing: false,
    });

    const badRev = await prisma.songRevision.create({
      data: {
        songId,
        version: 1,
        source: "WEB",
        action: "initial",
        snapshot: { title: "Corrupt", arrangements: [] },
      },
    });

    const badRes = await restoreRevisionRoute(
      new NextRequest(
        `http://localhost:3000/api/songs/${slug}/revisions/${badRev.id}/restore`,
        { method: "POST" }
      ),
      {
        params: Promise.resolve({
          slugOrId: slug,
          revisionId: String(badRev.id),
        }),
      }
    );
    expect(badRes.status).toBe(422);

    // Valid snapshot with 0 isDefault flags & archived song -> must normalize isDefault and un-archive
    const validRev = await prisma.songRevision.create({
      data: {
        songId,
        version: 2,
        source: "WEB",
        action: "edit_arrangement",
        snapshot: {
          title: "Restaurada",
          artist: null,
          lyrics: "L1",
          tagIds: [],
          arrangements: [
            {
              id: catalogArrId,
              name: "Padrão",
              key: "D",
              isDefault: false,
              youtubeUrl: null,
              units: [
                {
                  uid: "stable-uid-1",
                  type: "VERSE",
                  content: "[D]Linha 1",
                  order: 0,
                  notes: null,
                  repeatCount: 1,
                },
                {
                  uid: "stable-uid-2",
                  type: "CHORUS",
                  content: "[G]Refrão",
                  order: 1,
                  notes: null,
                  repeatCount: 1,
                },
              ],
            },
          ],
        },
      },
    });

    await prisma.song.update({
      where: { id: songId },
      data: { isDeleted: true },
    });

    const okRes = await restoreRevisionRoute(
      new NextRequest(
        `http://localhost:3000/api/songs/${slug}/revisions/${validRev.id}/restore`,
        { method: "POST" }
      ),
      {
        params: Promise.resolve({
          slugOrId: slug,
          revisionId: String(validRev.id),
        }),
      }
    );
    expect(okRes.status).toBe(200);

    const songAfter = await prisma.song.findUnique({
      where: { id: songId },
      include: {
        arrangements: {
          where: { isServiceArrangement: false },
          include: { units: { orderBy: { order: "asc" } } },
        },
      },
    });
    expect(songAfter?.isDeleted).toBe(false);
    expect(songAfter?.arrangements[0]?.isDefault).toBe(true);
    expect(songAfter?.arrangements[0]?.units.map((u) => u.order)).toEqual([
      1, 2,
    ]);
  });
});
