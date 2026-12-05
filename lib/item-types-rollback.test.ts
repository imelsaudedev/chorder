import { describe, expect, it } from "vitest";
import { convertNewItemTypes } from "./item-types-rollback";

const plan = (units: object[]) => ({ startTime: "19:00", sections: [{ id: "s1", label: "Culto", units }] });

describe("convertNewItemTypes (rollback de Vídeo e Encenação)", () => {
  it("sem Vídeo nem Encenação não converte nada", () => {
    expect(convertNewItemTypes(plan([{ clientId: "a", type: "FALA" }]))).toBeNull();
    expect(convertNewItemTypes(null)).toBeNull();
    expect(convertNewItemTypes({ sections: "x" })).toBeNull();
  });

  it("vídeo vira Outro com o link no começo da descrição", () => {
    const result = convertNewItemTypes(
      plan([
        {
          clientId: "v",
          type: "VIDEO",
          label: "Testemunho",
          durationMin: 4,
          metadata: { link: "https://youtu.be/abc", description: "Começa em 0:15" },
        },
        { clientId: "f", type: "FALA", label: "Boas-vindas" },
      ])
    );
    expect(result?.converted).toBe(1);
    const units = (result!.json as ReturnType<typeof plan>).sections[0].units as Record<string, unknown>[];
    expect(units[0]).toMatchObject({
      clientId: "v",
      type: "OUTRO",
      label: "Testemunho",
      durationMin: 4,
      metadata: {
        description: "Vídeo: https://youtu.be/abc\nComeça em 0:15",
        link: "https://youtu.be/abc",
        convertedFrom: "VIDEO",
      },
    });
    expect(units[1]).toEqual({ clientId: "f", type: "FALA", label: "Boas-vindas" });
  });

  it("encenação vira Outro com quem faz na descrição; mantém o resto do plano", () => {
    const result = convertNewItemTypes(
      plan([{ clientId: "e", type: "ENCENACAO", label: "O filho pródigo", metadata: { speaker: "Jovens" } }])
    );
    const json = result!.json as ReturnType<typeof plan>;
    expect(json.startTime).toBe("19:00");
    expect(json.sections[0]).toMatchObject({ id: "s1", label: "Culto" });
    expect(json.sections[0].units[0]).toMatchObject({
      type: "OUTRO",
      metadata: { description: "Encenação · Jovens", speaker: "Jovens", convertedFrom: "ENCENACAO" },
    });
  });

  it("item sem metadata (modelo) também converte", () => {
    const result = convertNewItemTypes({ sections: [{ units: [{ type: "VIDEO", label: "Vídeo" }] }] });
    expect((result!.json as { sections: { units: object[] }[] }).sections[0].units[0]).toMatchObject({
      type: "OUTRO",
      metadata: { description: "Vídeo", convertedFrom: "VIDEO" },
    });
  });
});
