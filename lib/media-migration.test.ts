import { describe, expect, it } from "vitest";
import { serviceMediaDataSchema } from "@/schemas/service-media";
import { migrateServiceMediaData, migrateTemplateItems } from "./media-migration";
import { entryTasks } from "./media-tasks";

const old = (id: string, functionId: number, text: string, over: object = {}) => ({
  id,
  functionId,
  text,
  file: "",
  colors: [] as string[],
  done: false,
  ...over,
});

describe("migração da Mídia para tarefas por função", () => {
  it("junta os cartões da mesma função do item (os MICs viram tarefas de um cartão), em ordem", () => {
    const raw = {
      entries: {
        musica: [
          old("m1", 2, "BIANCA", { colors: ["verde"], done: true }),
          old("m2", 2, "adol 1 ?", { colors: ["rosa"] }),
          old("a1", 1, "Banda completa"),
          old("m3", 2, "adol 2 ?", { colors: ["ambar"] }),
        ],
        video: [old("p1", 3, "", { file: "VIDEO 1_criancas" })],
      },
      crew: [{ functionId: 2, userId: null, name: "Kenji" }],
      labels: { musica: { title: "O amor do nosso Deus", aviso: "" } },
    };
    const result = migrateServiceMediaData(raw)!;
    expect(result.changed).toBe(true);
    const musica = result.data.entries.musica;
    expect(musica.map((e) => e.id)).toEqual(["m1", "a1"]);
    expect(entryTasks(musica[0]).map((t) => [t.text, t.colors, t.done])).toEqual([
      ["BIANCA", ["verde"], true],
      ["adol 1 ?", ["rosa"], false],
      ["adol 2 ?", ["ambar"], false],
    ]);
    // espelho para o código anterior, e cada ação já com `tasks`
    expect(musica[0]).toMatchObject({ text: "BIANCA · adol 1 ? · adol 2 ?", done: false });
    expect(musica[1].tasks).toHaveLength(1);
    expect(result.data.entries.video[0].tasks).toEqual([expect.objectContaining({ text: "", file: "VIDEO 1_criancas" })]);
    // equipe e origem ficam como estavam; o resultado é válido
    expect(result.data.crew).toEqual(raw.crew);
    expect(result.data.labels).toEqual(raw.labels);
    expect(serviceMediaDataSchema.safeParse(result.data).success).toBe(true);
  });

  it("rodar de novo não muda nada (idempotente)", () => {
    const first = migrateServiceMediaData({ entries: { u: [old("a", 1, "x"), old("b", 1, "y")] }, crew: [] })!;
    const second = migrateServiceMediaData(first.data)!;
    expect(second.changed).toBe(false);
    expect(second.data).toEqual(first.data);
  });

  it("dado inválido é ignorado (não converte nem quebra)", () => {
    expect(migrateServiceMediaData({ entries: "x" })).toBeNull();
  });

  it("modelos: as ações pré-salvas da mesma função viram uma, com tarefas", () => {
    const items = {
      defaultStartTime: "19:00",
      sections: [
        {
          type: "CULTO",
          units: [
            {
              type: "SONG",
              media: [
                { functionId: 2, text: "Lorenzo", file: "", colors: ["vermelho"] },
                { functionId: 2, text: "Kenji - headset", file: "", colors: ["branco"] },
                { functionId: 1, text: "Banda completa", file: "", colors: [] },
              ],
            },
            { type: "FALA" },
          ],
        },
      ],
    };
    const result = migrateTemplateItems(items);
    expect(result.changed).toBe(true);
    const media = (result.items as typeof items).sections[0].units[0].media as unknown as {
      functionId: number;
      tasks: { text: string; colors: string[] }[];
      text: string;
    }[];
    expect(media.map((m) => m.functionId)).toEqual([2, 1]);
    expect(media[0].tasks.map((t) => [t.text, t.colors])).toEqual([
      ["Lorenzo", ["vermelho"]],
      ["Kenji - headset", ["branco"]],
    ]);
    expect(media[0].text).toBe("Lorenzo · Kenji - headset");
    expect((result.items as typeof items).sections[0].units[1]).toEqual({ type: "FALA" });
    expect(migrateTemplateItems(result.items).changed).toBe(false);
  });
});
