import { ClientServiceTemplate } from "@/prisma/models";
import { describe, expect, it } from "vitest";
import { buildSectionsFromTemplate, buildTemplateItems, countTemplateMedia, summarizeTemplate } from "./template-utils";

function template(items: unknown): ClientServiceTemplate {
  return { id: 1, name: "Culto Dominical", items } as ClientServiceTemplate;
}

describe("summarizeTemplate", () => {
  it("conta seções, itens, duração total e horário", () => {
    const t = template({
      defaultStartTime: "09:00",
      sections: [
        { type: "CULTO", label: "Culto", units: [{ type: "SONG", durationMin: 5 }, { type: "FALA", durationMin: 80 }] },
        { type: "POS_CULTO", label: "Pós", units: [{ type: "AVISOS" }] },
      ],
    });
    expect(summarizeTemplate(t)).toBe("2 seções · 3 itens · 1h25 · 09:00");
  });

  it("usa o singular e omite o que não existe", () => {
    const t = template({ sections: [{ type: "CULTO", label: "Culto", units: [{ type: "FALA" }] }] });
    expect(summarizeTemplate(t)).toBe("1 seção · 1 item");
  });

  it("template vazio", () => {
    expect(summarizeTemplate(template({ sections: [] }))).toBe("0 seções · 0 itens");
  });
});

describe("buildSectionsFromTemplate", () => {
  it("monta um culto só com o esqueleto: música vira espaço em branco", () => {
    const t = template({
      sections: [
        {
          type: "CULTO",
          label: "Culto",
          units: [
            // Template antigo, com o arranjo hidratado dentro: precisa ser ignorado.
            { type: "SONG", label: "Música de abertura", durationMin: 5, arrangement: { id: 9 } },
            { type: "FALA", label: "Boas-vindas", durationMin: 3 },
          ],
        },
      ],
    });
    const [section] = buildSectionsFromTemplate(t);
    expect(section.units).toHaveLength(2);
    const [song, fala] = section.units;
    expect(song.type).toBe("SONG");
    expect(song.arrangementId).toBeNull();
    expect(song.arrangement).toBeUndefined();
    expect(song.label).toBe("Música de abertura");
    expect(song.durationMin).toBe(5);
    expect(fala.label).toBe("Boas-vindas");
    expect(song.clientId).not.toBe(fala.clientId);
  });
});

describe("ações da Mídia pré-salvas no modelo", () => {
  const template = {
    id: 1,
    name: "Culto de domingo",
    items: {
      defaultStartTime: "09:00",
      sections: [
        {
          type: "OTHER",
          label: "Abertura",
          units: [
            {
              type: "OUTRO",
              label: "Boas-vindas",
              durationMin: 5,
              metadata: null,
              media: [
                { functionId: 1, text: "Ligar a tela", file: "", colors: [] },
                { functionId: 4, text: "", file: "intro.mp4", colors: ["roxo"] },
                { functionId: 1, text: "", file: "" }, // inválida: sem texto nem arquivo
              ],
            },
            { type: "AVISOS", label: null, durationMin: 5, metadata: { items: [] } },
          ],
        },
      ],
    },
  } as unknown as ClientServiceTemplate;

  it("o culto novo recebe as ações no item (mediaSeed) e as inválidas ficam de fora", () => {
    const [section] = buildSectionsFromTemplate(template);
    expect(section.units[0].mediaSeed).toHaveLength(2);
    expect(section.units[0].mediaSeed?.[1]).toMatchObject({ functionId: 4, file: "intro.mp4", colors: ["roxo"] });
    expect(section.units[1].mediaSeed).toBeUndefined();
  });

  it("salvar o modelo depois de mexer na estrutura não apaga as ações da Mídia", () => {
    const sections = buildSectionsFromTemplate(template);
    // o Admin muda a duração e acrescenta um item
    sections[0].units[0] = { ...sections[0].units[0], durationMin: 8 };
    sections[0].units.push({ ...sections[0].units[1], clientId: "novo", type: "FALA", mediaSeed: undefined });
    const saved = buildTemplateItems("09:30", sections);
    const unit = saved.sections[0].units[0] as { durationMin: number; media: unknown[] };
    expect(unit.durationMin).toBe(8);
    expect(unit.media).toHaveLength(2);
    expect("media" in saved.sections[0].units[1]).toBe(false);
    expect(saved.defaultStartTime).toBe("09:30");
  });

  it("o resumo do modelo conta as ações", () => {
    expect(summarizeTemplate(template)).toContain("2 ações da Mídia");
    expect(countTemplateMedia(template)).toBe(2);
  });
});
