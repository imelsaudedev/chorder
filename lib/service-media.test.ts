import { describe, expect, it, vi } from "vitest";

vi.mock("@/prisma/client", () => ({ default: {} }));

import { canEditServiceMedia } from "./permissions";
import { parseMediaFunctionFields } from "./media-functions";
import { dropEmptyKeys } from "./service-media";
import { avisoKey, orphanKeys, planEntryKeys } from "./media-keys";
import { serviceMediaPutSchema, type MediaEntry } from "@/schemas/service-media";

const entry: MediaEntry = { id: "e1", functionId: 1, text: "x", file: "", colors: [], done: false };

describe("camada de mídia", () => {
  it("só Mídia e Admin editam", () => {
    expect(canEditServiceMedia(["MEDIA"])).toBe(true);
    expect(canEditServiceMedia(["ADMIN"])).toBe(true);
    expect(canEditServiceMedia(["WORSHIP"])).toBe(false);
    expect(canEditServiceMedia([])).toBe(false);
  });

  it("as chaves do plano incluem itens e avisos", () => {
    const plan = {
      sections: [
        { units: [{ clientId: "a", type: "FALA" }, { clientId: "b", type: "AVISOS", metadata: { items: [{ id: "x", text: "t" }] } }] },
      ],
    };
    expect([...planEntryKeys(plan)].sort()).toEqual(["a", "b", avisoKey("b", "x"), "b"].filter((v, i, l) => l.indexOf(v) === i).sort());
  });

  it("notas de itens ou avisos removidos ficam como órfãs, não são apagadas", () => {
    const plan = { sections: [{ units: [{ clientId: "a", type: "AVISOS", metadata: { items: [{ id: "x", text: "t" }] } }] }] };
    const entries = { a: [entry], [avisoKey("a", "x")]: [entry], [avisoKey("a", "gone")]: [entry], z: [entry], vazio: [] };
    expect(orphanKeys(entries, plan).sort()).toEqual([avisoKey("a", "gone"), "z"].sort());
    expect(Object.keys(dropEmptyKeys({ entries, crew: [], labels: {} }).entries).sort()).toEqual(
      ["a", avisoKey("a", "gone"), avisoKey("a", "x"), "z"].sort()
    );
  });

  it("valida o corpo do PUT", () => {
    const ok = { data: { entries: { a: [entry] }, crew: [] }, updatedAt: null };
    expect(serviceMediaPutSchema.safeParse(ok).success).toBe(true);
    // uma ação precisa de texto ou de arquivo
    const empty = { data: { entries: { a: [{ ...entry, text: " ", file: "" }] }, crew: [] }, updatedAt: null };
    expect(serviceMediaPutSchema.safeParse(empty).success).toBe(false);
    const onlyFile = { data: { entries: { a: [{ ...entry, text: "", file: "slide.png" }] }, crew: [] }, updatedAt: null };
    expect(serviceMediaPutSchema.safeParse(onlyFile).success).toBe(true);
    // registro antigo, sem o campo `file`, continua válido
    const legacy = { data: { entries: { a: [{ id: "e1", kind: "note", functionId: 1, text: "x", colors: [], done: false }] }, crew: [] }, updatedAt: null };
    expect(serviceMediaPutSchema.safeParse(legacy).success).toBe(true);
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
