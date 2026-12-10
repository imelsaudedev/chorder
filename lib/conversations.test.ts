import { describe, expect, it } from "vitest";
import { activeMediaTaskIds, bubbleState, conversationPatchSchema, summarizeConversations } from "./conversations";

const at = (min: number) => new Date(Date.UTC(2026, 11, 13, 19, min));
const c = (taskId: string, authorId: string | null, min: number, body = "oi", kind = "media-task") => ({
  kind,
  taskId,
  body,
  createdAt: at(min),
  authorId,
  authorName: authorId ?? "Sem conta",
  author: authorId ? { name: authorId.toUpperCase() } : null,
});

describe("summarizeConversations", () => {
  const active = new Map([["media-task" as const, new Set(["t1", "t2", "t3"])]]);

  it("participa quem comentou; novidade é só o que outros escreveram depois da leitura", () => {
    const r = summarizeConversations({
      comments: [c("t1", "ana", 1), c("t1", "bia", 2), c("t1", "ana", 3), c("t1", "bia", 4, "última")],
      states: [],
      reads: [{ kind: "media-task", ref: "t1", readAt: at(3) }],
      activeRefs: active,
      viewerId: "ana",
    });
    expect(r.conversations).toEqual([
      {
        kind: "media-task",
        ref: "t1",
        count: 4,
        lastAt: at(4).toISOString(),
        last: { authorName: "BIA", body: "última" },
        participating: true,
        unread: 1,
        resolved: null,
      },
    ]);
    expect(r.forYouUnread).toBe(1);
    expect(r.othersUnread).toBe(0);
  });

  it("sem leitura, tudo o que outros escreveram é novidade; o próprio comentário nunca é", () => {
    const r = summarizeConversations({
      comments: [c("t1", "ana", 1), c("t1", "bia", 2), c("t2", "bia", 5)],
      states: [],
      reads: [],
      activeRefs: active,
      viewerId: "ana",
    });
    const t1 = r.conversations.find((x) => x.ref === "t1")!;
    const t2 = r.conversations.find((x) => x.ref === "t2")!;
    expect(t1.unread).toBe(1);
    expect(t2).toMatchObject({ participating: false, unread: 1 });
    expect(r.forYouUnread).toBe(1);
    expect(r.othersUnread).toBe(1);
  });

  it("esconde conversas de tarefas que não existem mais e ordena da mais recente", () => {
    const r = summarizeConversations({
      comments: [c("t1", "bia", 1), c("removida", "bia", 9), c("t3", "bia", 5)],
      states: [],
      reads: [],
      activeRefs: active,
      viewerId: "ana",
    });
    expect(r.conversations.map((x) => x.ref)).toEqual(["t3", "t1"]);
  });

  it("resolvida mostra quem resolveu (nome atual da conta ou o guardado)", () => {
    const r = summarizeConversations({
      comments: [c("t1", "bia", 1), c("t2", "bia", 2)],
      states: [
        { kind: "media-task", ref: "t1", resolvedAt: at(3), resolvedByName: "Bia antiga", resolvedBy: { name: "Bia" } },
        { kind: "media-task", ref: "t2", resolvedAt: null, resolvedByName: null },
      ],
      reads: [],
      activeRefs: active,
      viewerId: "ana",
    });
    expect(r.conversations.find((x) => x.ref === "t1")!.resolved).toEqual({ byName: "Bia", at: at(3).toISOString() });
    expect(r.conversations.find((x) => x.ref === "t2")!.resolved).toBeNull();
  });

  it("conversa é tipo + referência: mesma referência em outro tipo é outra conversa; tipo que a pessoa não usa fica de fora", () => {
    const r = summarizeConversations({
      comments: [c("t1", "bia", 1), c("t1", "bia", 2, "de outro tipo", "outro"), c("t1", "bia", 3, "oi", "media-task")],
      states: [{ kind: "outro", ref: "t1", resolvedAt: at(4), resolvedByName: "Bia" }],
      reads: [{ kind: "outro", ref: "t1", readAt: at(9) }],
      activeRefs: active,
      viewerId: "ana",
    });
    expect(r.conversations).toHaveLength(1);
    expect(r.conversations[0]).toMatchObject({ kind: "media-task", ref: "t1", count: 2, unread: 2, resolved: null });
  });
});

describe("bubbleState", () => {
  const base = { kind: "media-task" as const, ref: "t", count: 1, lastAt: "", last: { authorName: "", body: "" }, resolved: null };
  it("azul só com novidade para quem participa; resolvida vence", () => {
    expect(bubbleState(undefined)).toBe("normal");
    expect(bubbleState({ ...base, participating: true, unread: 2 })).toBe("new");
    expect(bubbleState({ ...base, participating: false, unread: 2 })).toBe("normal");
    expect(bubbleState({ ...base, participating: true, unread: 0, resolved: { byName: "A", at: "" } })).toBe("resolved");
  });
});

describe("activeMediaTaskIds", () => {
  it("junta as tarefas de todas as chaves, inclusive ação antiga sem tarefas", () => {
    const entry = { id: "e1", functionId: 1, text: "", file: "", colors: [], done: false };
    const ids = activeMediaTaskIds({
      entries: {
        u1: [{ ...entry, tasks: [{ id: "a", text: "x", colors: [], file: "", done: false }] }],
        "@pre1": [{ ...entry, id: "e2", text: "antiga" }],
        vazio: [{ ...entry, id: "e3" }],
      },
    } as never);
    expect([...ids].sort()).toEqual(["a", "e2-1"]);
  });
});

describe("conversationPatchSchema", () => {
  it("aceita ler, resolver e reabrir", () => {
    expect(conversationPatchSchema.safeParse({ action: "read", refs: ["a"] }).success).toBe(true);
    expect(conversationPatchSchema.safeParse({ action: "resolve", ref: "a" }).success).toBe(true);
    expect(conversationPatchSchema.safeParse({ action: "reopen", ref: "a" }).success).toBe(true);
    expect(conversationPatchSchema.safeParse({ action: "read", refs: [] }).success).toBe(false);
    expect(conversationPatchSchema.safeParse({ action: "apagar", ref: "a" }).success).toBe(false);
  });

  it("sem tipo vale a Mídia (aba antiga); tipo desconhecido é recusado", () => {
    const parsed = conversationPatchSchema.safeParse({ action: "resolve", ref: "a" });
    expect(parsed.success && parsed.data.kind).toBe("media-task");
    expect(conversationPatchSchema.safeParse({ action: "resolve", kind: "outro", ref: "a" }).success).toBe(false);
  });
});

describe("tipos de conversa", () => {
  it("blocos da cifra: Louvor, Mídia e Admin; tarefas da Mídia: só Mídia e Admin", async () => {
    const { usableKinds, songBlockRef } = await import("./conversation-kinds");
    expect(usableKinds(["WORSHIP"])).toEqual(["song-block"]);
    expect(usableKinds(["MEDIA"])).toEqual(["media-task", "song-block"]);
    expect(usableKinds(["ADMIN"])).toEqual(["media-task", "song-block"]);
    expect(usableKinds([])).toEqual([]);
    expect(songBlockRef(12, "abc")).toBe("12:abc");
  });
});
