import { describe, expect, it } from "vitest";
import { continuesPrevious, type MediaCommentView } from "./media-comments";

const c = (id: number, authorId: string | null, name: string, at: string): MediaCommentView => ({
  id,
  kind: "media-task",
  taskId: "t",
  body: "x",
  createdAt: at,
  editedAt: null,
  author: { id: authorId, name, image: null },
  mine: false,
  canDelete: false,
});

describe("continuesPrevious", () => {
  it("junta a mesma pessoa em até 5 minutos", () => {
    expect(continuesPrevious(c(1, "a", "Ana", "2026-12-10T10:00:00Z"), c(2, "a", "Ana", "2026-12-10T10:05:00Z"))).toBe(true);
  });
  it("separa depois de 5 minutos, outra pessoa ou o primeiro", () => {
    expect(continuesPrevious(c(1, "a", "Ana", "2026-12-10T10:00:00Z"), c(2, "a", "Ana", "2026-12-10T10:05:01Z"))).toBe(false);
    expect(continuesPrevious(c(1, "a", "Ana", "2026-12-10T10:00:00Z"), c(2, "b", "Bia", "2026-12-10T10:01:00Z"))).toBe(false);
    expect(continuesPrevious(undefined, c(2, "a", "Ana", "2026-12-10T10:01:00Z"))).toBe(false);
  });
  it("sem conta, compara pelo nome", () => {
    expect(continuesPrevious(c(1, null, "Visita", "2026-12-10T10:00:00Z"), c(2, null, "Visita", "2026-12-10T10:01:00Z"))).toBe(true);
  });
});
