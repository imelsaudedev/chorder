import { GET, POST } from "@/app/api/admin/songs/embeddings/route";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetLiveUserAuth } = vi.hoisted(() => ({
  mockGetLiveUserAuth: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => ({
  getLiveUserAuth: mockGetLiveUserAuth,
}));

describe("/api/admin/songs/embeddings integration", () => {
  beforeEach(() => {
    mockGetLiveUserAuth.mockReset();
  });

  it("returns 401 for unauthenticated users", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: false,
      userId: null,
      roles: [],
      realRoles: [],
      isPreviewing: false,
    });

    expect((await GET()).status).toBe(401);
    const postReq = new NextRequest(
      "http://localhost:3000/api/admin/songs/embeddings",
      { method: "POST", body: JSON.stringify({ batchSize: 5 }) }
    );
    expect((await POST(postReq)).status).toBe(401);
  });

  it("returns 403 for non-admin authenticated users", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-worship",
      roles: ["WORSHIP"],
      realRoles: ["WORSHIP"],
      isPreviewing: false,
    });

    expect((await GET()).status).toBe(403);
    const postReq = new NextRequest(
      "http://localhost:3000/api/admin/songs/embeddings",
      { method: "POST", body: JSON.stringify({ batchSize: 5 }) }
    );
    expect((await POST(postReq)).status).toBe(403);
  });

  it("returns embedding status for ADMIN users", async () => {
    mockGetLiveUserAuth.mockResolvedValue({
      authenticated: true,
      userId: "u-admin",
      roles: ["ADMIN"],
      realRoles: ["ADMIN"],
      isPreviewing: false,
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(typeof data.totalSongs).toBe("number");
    expect(typeof data.indexedSongs).toBe("number");
    expect(typeof data.pendingSongs).toBe("number");
    expect(typeof data.configured).toBe("boolean");
  });
});
