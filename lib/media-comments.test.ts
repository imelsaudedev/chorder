import { describe, expect, it } from "vitest";
import { countByTask, formatCommentTime, newCommentSchema, toCommentView } from "./media-comments";

describe("comentários da Mídia", () => {
  it("hora: hoje, ontem ou dia/mês", () => {
    const now = new Date(2026, 11, 6, 22, 0);
    expect(formatCommentTime(new Date(2026, 11, 6, 21, 10).toISOString(), now)).toBe("hoje, 21:10");
    expect(formatCommentTime(new Date(2026, 11, 5, 9, 5).toISOString(), now)).toBe("ontem, 09:05");
    expect(formatCommentTime(new Date(2026, 10, 12, 19, 5).toISOString(), now)).toBe("12/11, 19:05");
  });

  it("quem pode editar e apagar; sem conta, vale o nome guardado", () => {
    const row = { id: 1, kind: "media-task", taskId: "t", body: "x", createdAt: new Date(), editedAt: null, authorId: null, authorName: "Ana", author: null };
    expect(toCommentView(row, { userId: "u", isAdmin: false })).toMatchObject({ author: { name: "Ana" }, mine: false, canDelete: false });
    expect(toCommentView(row, { userId: "u", isAdmin: true }).canDelete).toBe(true);
    expect(toCommentView({ ...row, authorId: "u" }, { userId: "u", isAdmin: false })).toMatchObject({ mine: true, canDelete: true });
  });

  it("texto obrigatório e conta por tarefa", () => {
    expect(newCommentSchema.safeParse({ taskId: "t", body: "  " }).success).toBe(false);
    // Sem tipo (aba aberta antes dos tipos), vale a Mídia.
    const parsed = newCommentSchema.safeParse({ taskId: "t", body: "oi" });
    expect(parsed.success && parsed.data.kind).toBe("media-task");
    expect(countByTask([{ taskId: "a" }, { taskId: "a" }, { taskId: "b" }])).toEqual({ a: 2, b: 1 });
  });
});
