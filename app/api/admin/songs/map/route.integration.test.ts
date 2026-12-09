import { GET as getMap } from "@/app/api/admin/songs/map/route";
import { GET as getNeighbors } from "@/app/api/admin/songs/map/neighbors/route";
import { POST as projectMap } from "@/app/api/admin/songs/map/project/route";
import { SONG_EMBEDDING_MODEL } from "@/lib/song-embeddings";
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
        await projectMap(
          new NextRequest("http://localhost:3000/api/admin/songs/map/project", {
            method: "POST",
            body: JSON.stringify({ xPos: "alegria", yPos: "adoração" }),
          })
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
});
