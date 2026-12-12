import { POST as batchTags } from "@/app/api/admin/songs/batch-tags/route";
import { GET as getMap } from "@/app/api/admin/songs/map/route";
import { GET as getNeighbors } from "@/app/api/admin/songs/map/neighbors/route";
import { POST as searchVector } from "@/app/api/admin/songs/map/search-vector/route";
import {
  SONG_EMBEDDING_MODEL,
  clearSongEmbeddingsCache,
} from "@/lib/song-embeddings";
import { clearUmapCache } from "@/lib/song-map";
import prisma from "@/prisma/client";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetLiveUserAuth } = vi.hoisted(() => ({
  mockGetLiveUserAuth: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => ({
  getLiveUserAuth: mockGetLiveUserAuth,
}));

describe("Admin songs map API integration", () => {
  const slugs = ["map-test-1", "map-test-2", "map-test-3"];
  let songIds: number[] = [];

  beforeEach(async () => {
    mockGetLiveUserAuth.mockReset();
    clearUmapCache();
    clearSongEmbeddingsCache();
    await prisma.song.deleteMany({ where: { slug: { in: slugs } } });

    const created = await Promise.all([
      prisma.song.create({
        data: { title: "Map Song A", slug: slugs[0], lyrics: "A" },
      }),
      prisma.song.create({
        data: { title: "Map Song B", slug: slugs[1], lyrics: "B" },
      }),
      prisma.song.create({
        data: { title: "Map Song C", slug: slugs[2], lyrics: "C" },
      }),
    ]);
    songIds = created.map((s) => s.id);

    await prisma.songEmbedding.createMany({
      data: [
        {
          songId: songIds[0],
          model: SONG_EMBEDDING_MODEL,
          contentHash: "h1",
          embedding: [1, 0, 0],
        },
        {
          songId: songIds[1],
          model: SONG_EMBEDDING_MODEL,
          contentHash: "h2",
          embedding: [0.95, 0.05, 0],
        },
        {
          songId: songIds[2],
          model: SONG_EMBEDDING_MODEL,
          contentHash: "h3",
          embedding: [0, 1, 0],
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.song.deleteMany({ where: { slug: { in: slugs } } });
  });

  it("blocks unauthenticated (401) and non-admin (403) access", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: false,
      userId: null,
      roles: [],
      realRoles: [],
      isPreviewing: false,
    });

    expect(
      (await getMap(new NextRequest("http://localhost:3000/api/admin/songs/map")))
        .status
    ).toBe(401);
    expect(
      (
        await searchVector(
          new NextRequest(
            "http://localhost:3000/api/admin/songs/map/search-vector",
            {
              method: "POST",
              body: JSON.stringify({ query: "ceia do senhor" }),
            }
          )
        )
      ).status
    ).toBe(401);

    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-worship",
      roles: ["WORSHIP"],
      realRoles: ["WORSHIP"],
      isPreviewing: false,
    });

    expect(
      (await getMap(new NextRequest("http://localhost:3000/api/admin/songs/map")))
        .status
    ).toBe(403);
    expect(
      (
        await getNeighbors(
          new NextRequest(
            `http://localhost:3000/api/admin/songs/map/neighbors?songId=${songIds[0]}`
          )
        )
      ).status
    ).toBe(403);
  });

  it("returns UMAP map points and nearest neighbors for ADMIN users", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-admin",
      roles: ["ADMIN"],
      realRoles: ["ADMIN"],
      isPreviewing: false,
    });

    const mapRes = await getMap(
      new NextRequest("http://localhost:3000/api/admin/songs/map?k=2&dims=3&granularity=local")
    );
    expect(mapRes.status).toBe(200);
    const mapData = await mapRes.json();
    expect(mapData.points.length).toBeGreaterThanOrEqual(3);
    expect(mapData.k).toBe(2);
    expect(mapData.dims).toBe(3);
    expect(mapData.granularity).toBe("local");
    expect(typeof mapData.points[0].umapZ).toBe("number");

    const neighborsRes = await getNeighbors(
      new NextRequest(
        `http://localhost:3000/api/admin/songs/map/neighbors?songId=${songIds[0]}`
      )
    );
    expect(neighborsRes.status).toBe(200);
    const neighborsData = await neighborsRes.json();
    expect(neighborsData.neighbors[0].id).toBe(songIds[1]);
  });

  it("batch adds and removes tags for ADMIN users and blocks non-admins", async () => {
    const group = await prisma.tagGroup.create({
      data: { name: "Map Test Group", selection: "MULTI" },
    });
    const tag = await prisma.tag.create({
      data: { name: "Map Test Tag", tagGroupId: group.id },
    });

    try {
      mockGetLiveUserAuth.mockResolvedValue({
        authenticated: true,
        userId: "u-worship",
        roles: ["WORSHIP"],
        realRoles: ["WORSHIP"],
        isPreviewing: false,
      });

      const forbiddenRes = await batchTags(
        new NextRequest("http://localhost:3000/api/admin/songs/batch-tags", {
          method: "POST",
          body: JSON.stringify({
            songIds: [songIds[0], songIds[1]],
            tagId: tag.id,
            action: "add",
          }),
        })
      );
      expect(forbiddenRes.status).toBe(403);

      mockGetLiveUserAuth.mockResolvedValue({
        authenticated: true,
        userId: "u-admin",
        roles: ["ADMIN"],
        realRoles: ["ADMIN"],
        isPreviewing: false,
      });

      const addRes = await batchTags(
        new NextRequest("http://localhost:3000/api/admin/songs/batch-tags", {
          method: "POST",
          body: JSON.stringify({
            songIds: [songIds[0], songIds[1]],
            tagId: tag.id,
            action: "add",
          }),
        })
      );
      expect(addRes.status).toBe(200);

      const s0 = await prisma.song.findUnique({
        where: { id: songIds[0] },
        include: { tags: true },
      });
      expect(s0?.tags.map((t) => t.id)).toContain(tag.id);

      const removeRes = await batchTags(
        new NextRequest("http://localhost:3000/api/admin/songs/batch-tags", {
          method: "POST",
          body: JSON.stringify({
            songIds: [songIds[0]],
            tagId: tag.id,
            action: "remove",
          }),
        })
      );
      expect(removeRes.status).toBe(200);

      const s0After = await prisma.song.findUnique({
        where: { id: songIds[0] },
        include: { tags: true },
      });
      expect(s0After?.tags.map((t) => t.id)).not.toContain(tag.id);
    } finally {
      await prisma.tag.deleteMany({ where: { id: tag.id } });
      await prisma.tagGroup.deleteMany({ where: { id: group.id } });
    }
  });
});
