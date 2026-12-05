import { describe, expect, it } from "vitest";
import { SERVICE_PROFILES, serviceProfile } from "./service-profile";

describe("serviceProfile", () => {
  it("sem escopo vale o da igreja", () => {
    expect(serviceProfile(undefined)).toBe(SERVICE_PROFILES.CHURCH);
    expect(serviceProfile(null)).toBe(SERVICE_PROFILES.CHURCH);
  });

  it("igreja: título obrigatório, modelos, pregador e dirigente", () => {
    const p = serviceProfile("CHURCH");
    expect(p).toMatchObject({ titleRequired: true, showTemplates: true, showPreacher: true, leader: "dirigente" });
    expect(p.itemTypes).toHaveLength(9);
    expect(p.itemTypes).toEqual(expect.arrayContaining(["VIDEO", "ENCENACAO"]));
    // Outro fica por último no menu
    expect(p.itemTypes.at(-1)).toBe("OUTRO");
    expect(p.defaultSection).toEqual({ type: "CULTO", label: "Culto" });
    expect(p.chooseSectionType).toBe(true);
  });

  it("pessoal: título opcional, sem modelos nem pregador, quem conduz", () => {
    const p = serviceProfile("PERSONAL");
    expect(p).toMatchObject({
      titleRequired: false,
      suggestTitle: false,
      showTemplates: false,
      showPreacher: false,
      leader: "conduz",
      chooseSectionType: false,
      toastOnSave: true,
    });
    expect(p.itemTypes).toEqual(["SONG", "LEITURA", "ORACAO", "FALA", "OUTRO"]);
    expect(p.itemTypes).not.toContain("AVISOS");
    expect(p.itemTypes).not.toContain("SERMAO");
    // Vídeo e Encenação são só da liturgia da igreja
    expect(p.itemTypes).not.toContain("VIDEO");
    expect(p.itemTypes).not.toContain("ENCENACAO");
    expect(p.defaultSection).toEqual({ type: "ESPECIAL", label: "Roteiro" });
  });
});
