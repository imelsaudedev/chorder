import { describe, expect, it, vi } from "vitest";

vi.mock("@/prisma/client", () => ({ default: {} }));

import { canEditServiceMedia } from "./permissions";
import { parseMediaFunctionFields } from "./media-functions";
import { planClientIds, pruneOrphanEntries } from "./service-media";
import { serviceMediaPutSchema, type MediaEntry } from "@/schemas/service-media";

const entry: MediaEntry = { id: "e1", kind: "note", functionId: 1, text: "x", colors: [], done: false };

describe("camada de mídia", () => {
  it("só Mídia e Admin editam", () => {
    expect(canEditServiceMedia(["MEDIA"])).toBe(true);
    expect(canEditServiceMedia(["ADMIN"])).toBe(true);
    expect(canEditServiceMedia(["WORSHIP"])).toBe(false);
    expect(canEditServiceMedia([])).toBe(false);
  });

  it("poda entradas de itens que saíram do roteiro", () => {
    const plan = { sections: [{ units: [{ clientId: "a" }, { clientId: "b" }] }] };
    const data = { entries: { a: [entry], z: [entry], b: [] }, crew: [] };
    expect(pruneOrphanEntries(data, planClientIds(plan)).entries).toEqual({ a: [entry] });
  });

  it("valida o corpo do PUT", () => {
    const ok = { data: { entries: { a: [entry] }, crew: [] }, updatedAt: null };
    expect(serviceMediaPutSchema.safeParse(ok).success).toBe(true);
    const bad = { data: { entries: { a: [{ ...entry, colors: ["neon"] }] }, crew: [] }, updatedAt: null };
    expect(serviceMediaPutSchema.safeParse(bad).success).toBe(false);
  });

  it("valida funções: nome, paleta e parcial", () => {
    expect(parseMediaFunctionFields({ name: " OBS " }, { partial: false })).toEqual({
      data: { name: "OBS", color: "#6b7280", usesColors: false, preferred: [] },
    });
    expect("error" in parseMediaFunctionFields({ name: "" }, { partial: false })).toBe(true);
    expect("error" in parseMediaFunctionFields({ name: "A", color: "azul" }, { partial: false })).toBe(true);
    expect(parseMediaFunctionFields({ name: "A", color: "#AABBCC" }, { partial: false })).toMatchObject({
      data: { color: "#aabbcc" },
    });
    expect(
      parseMediaFunctionFields({ name: "A", preferred: [{ userId: null, name: " Caio " }] }, { partial: false })
    ).toMatchObject({ data: { preferred: [{ userId: null, name: "Caio" }] } });
    expect("error" in parseMediaFunctionFields({ name: "A", preferred: [{ name: "" }] }, { partial: false })).toBe(true);
    expect(parseMediaFunctionFields({ usesColors: true }, { partial: true })).toEqual({
      data: { usesColors: true },
    });
  });
});
