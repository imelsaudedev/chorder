import { mediaColorSchema, mediaEntrySchema, serviceMediaDataSchema } from "@/schemas/service-media";
import { describe, expect, it } from "vitest";
import { entryTasks, legacyMirror, moveItem, taskProgress, withTasks } from "./media-tasks";
import { buildSeedMediaData } from "./service-media";

const legacy = { id: "e1", functionId: 1, text: "Fundo escuro", file: "", colors: ["roxo" as const], done: true };

describe("tarefas da Mídia", () => {
  it("ação antiga (sem tasks) vale como uma tarefa; só arquivo, nenhuma", () => {
    expect(entryTasks(legacy)).toEqual([{ id: "e1-1", text: "Fundo escuro", colors: ["roxo"], done: true }]);
    expect(entryTasks({ ...legacy, text: "", done: false })).toEqual([]);
  });

  it("espelho antigo: textos juntos, só as cores originais (sem meia/meia), ✓ com tudo feito", () => {
    const m = legacyMirror([
      { text: "Subir playback", colors: ["azul", "anil", "azul/ambar"], done: true },
      { text: "Baixar luz", colors: ["roxo", "azul"], done: false },
    ]);
    expect(m).toEqual({ text: "Subir playback · Baixar luz", colors: ["azul", "roxo"], done: false });
    expect(legacyMirror([], true).done).toBe(true);
  });

  it("a ação com tarefas continua válida para o esquema antigo e o novo", () => {
    const e = withTasks({ ...legacy, done: false }, [
      { id: "t1", text: "A", colors: ["lavanda/branco-quente"], done: true },
      { id: "t2", text: "B", colors: [], done: true },
    ]);
    expect(e.done).toBe(true);
    expect(e.colors).toEqual([]); // nenhuma cor original
    expect(mediaEntrySchema.safeParse(e).success).toBe(true);
    expect(taskProgress(e.tasks!)).toEqual({ done: 2, total: 2 });
  });

  it("cor: uma do nome ou meia/meia de duas diferentes", () => {
    expect(mediaColorSchema.safeParse("azul").success).toBe(true);
    expect(mediaColorSchema.safeParse("azul/ambar").success).toBe(true);
    expect(mediaColorSchema.safeParse("azul/azul").success).toBe(false);
    expect(mediaColorSchema.safeParse("azul/ambar/rosa").success).toBe(false);
    expect(mediaColorSchema.safeParse("cinza").success).toBe(false);
  });

  it("dados antigos (sem tasks) seguem válidos", () => {
    expect(serviceMediaDataSchema.safeParse({ entries: { u1: [legacy] }, crew: [] }).success).toBe(true);
  });

  it("moveItem tira e insere", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("culto novo a partir do modelo: as tarefas pré-salvas chegam com id e sem ✓", () => {
    const plan = {
      sections: [
        {
          units: [
            {
              clientId: "u1",
              mediaSeed: [
                { functionId: 4, text: "x", file: "", colors: [], tasks: [{ text: "Luz A", colors: ["azul/ambar"] }, { text: "Luz B", colors: [] }] },
                { functionId: 1, text: "Ligar a tela", file: "", colors: [] },
              ],
            },
          ],
        },
      ],
    };
    const data = buildSeedMediaData(plan, new Set([1, 4]))!;
    const [luzes, tela] = data.entries.u1;
    expect(luzes.tasks!.map((t) => [t.text, t.colors, t.done])).toEqual([
      ["Luz A", ["azul/ambar"], false],
      ["Luz B", [], false],
    ]);
    expect(luzes.text).toBe("Luz A · Luz B");
    expect(tela.tasks).toEqual([expect.objectContaining({ text: "Ligar a tela", done: false })]);
    expect(serviceMediaDataSchema.safeParse(data).success).toBe(true);
  });
});
