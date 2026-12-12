import { mediaColorSchema, mediaEntrySchema, mediaTaskSchema, serviceMediaDataSchema, type MediaEntry } from "@/schemas/service-media";
import { describe, expect, it } from "vitest";
import { entryTasks, legacyMirror, mergeByFunction, moveItem, pasteTasks, taskProgress, taskSuggestions, withTasks, type TaskSuggestion } from "./media-tasks";
import { buildSeedMediaData } from "./service-media";

const legacy = (over: Partial<MediaEntry> = {}): MediaEntry => ({
  id: "e1",
  functionId: 1,
  text: "Fundo escuro",
  file: "",
  colors: ["roxo"],
  done: true,
  ...over,
});
const task = (id: string, text: string, over: object = {}) => ({ id, text, colors: [], file: "", done: false, ...over });

describe("tarefas da Mídia", () => {
  it("ação antiga (sem tasks) vale como uma tarefa, com o arquivo dela; vazia, nenhuma", () => {
    expect(entryTasks(legacy({ file: "slide.png" }))).toEqual([
      { id: "e1-1", text: "Fundo escuro", colors: ["roxo"], file: "slide.png", done: true },
    ]);
    expect(entryTasks(legacy({ text: "", file: "video.mp4", done: false }))).toEqual([
      { id: "e1-1", text: "", colors: ["roxo"], file: "video.mp4", done: false },
    ]);
    expect(entryTasks(legacy({ text: "", file: "" }))).toEqual([]);
  });

  it("espelho antigo: textos juntos, o primeiro arquivo, só as cores originais, ✓ com tudo feito", () => {
    const m = legacyMirror([
      { text: "Subir playback", colors: ["azul", "anil", "azul/ambar"], file: "", done: true },
      { text: "", colors: ["roxo", "azul"], file: "VIDEO 1.mp4", done: false },
    ]);
    expect(m).toEqual({ text: "Subir playback", file: "VIDEO 1.mp4", colors: ["azul", "roxo"], done: false });
  });

  it("a ação com tarefas segue válida para o esquema (o antigo lê o espelho)", () => {
    const e = withTasks(legacy({ done: false }), [
      task("t1", "A", { colors: ["lavanda/branco-quente"], done: true }),
      task("t2", "", { file: "cartaz.png", done: true }),
    ]);
    expect(e).toMatchObject({ done: true, colors: [], text: "A", file: "cartaz.png" });
    expect(mediaEntrySchema.safeParse(e).success).toBe(true);
    expect(taskProgress(e.tasks)).toEqual({ done: 2, total: 2 });
  });

  it("tarefa precisa de texto ou arquivo", () => {
    expect(mediaTaskSchema.safeParse(task("t", "", { file: "x.png" })).success).toBe(true);
    expect(mediaTaskSchema.safeParse(task("t", "  ")).success).toBe(false);
  });

  it("um cartão por função: junta as ações da mesma função na primeira, em ordem", () => {
    const list = [
      legacy({ id: "a", functionId: 2, text: "BIANCA", colors: [], done: true }),
      legacy({ id: "b", functionId: 1, text: "Banda completa", colors: [] }),
      legacy({ id: "c", functionId: 2, text: "adol 1 ?", colors: ["rosa"], done: false }),
      legacy({ id: "d", functionId: 2, text: "", file: "mic-map.pdf", colors: [], done: false }),
    ];
    const merged = mergeByFunction(list);
    expect(merged.map((e) => e.id)).toEqual(["a", "b"]);
    expect(entryTasks(merged[0]).map((t) => [t.text, t.file, t.done])).toEqual([
      ["BIANCA", "", true],
      ["adol 1 ?", "", false],
      ["", "mic-map.pdf", false],
    ]);
    expect(merged[0]).toMatchObject({ text: "BIANCA · adol 1 ?", file: "mic-map.pdf", colors: ["rosa"], done: false });
    expect(merged[1]).toBe(list[1]); // já era único: volta como estava
    expect(serviceMediaDataSchema.safeParse({ entries: { u1: merged }, crew: [] }).success).toBe(true);
  });

  it("cor: uma do nome ou meia/meia de duas diferentes", () => {
    expect(mediaColorSchema.safeParse("azul").success).toBe(true);
    expect(mediaColorSchema.safeParse("azul/ambar").success).toBe(true);
    expect(mediaColorSchema.safeParse("azul/azul").success).toBe(false);
    expect(mediaColorSchema.safeParse("azul/ambar/rosa").success).toBe(false);
    expect(mediaColorSchema.safeParse("cinza").success).toBe(false);
    // cor livre (seletor do aparelho), sozinha ou no meia/meia
    expect(mediaColorSchema.safeParse("#3366ff").success).toBe(true);
    expect(mediaColorSchema.safeParse("azul/#3366ff").success).toBe(true);
    expect(mediaColorSchema.safeParse("#3366FF").success).toBe(false); // sempre em minúsculas
    expect(mediaColorSchema.safeParse("#36f").success).toBe(false);
  });

  it("dados antigos (sem tasks) seguem válidos", () => {
    expect(serviceMediaDataSchema.safeParse({ entries: { u1: [legacy()] }, crew: [] }).success).toBe(true);
  });

  it("moveItem tira e insere", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("culto novo a partir do modelo: tarefas com id e sem ✓, um cartão por função", () => {
    const plan = {
      sections: [
        {
          units: [
            {
              clientId: "u1",
              mediaSeed: [
                {
                  functionId: 4,
                  text: "x",
                  file: "",
                  colors: [],
                  tasks: [
                    { text: "Luz A", colors: ["azul/ambar"], file: "" },
                    { text: "", colors: [], file: "roteiro-luz.pdf" },
                  ],
                },
                { functionId: 1, text: "Ligar a tela", file: "", colors: [] },
                { functionId: 4, text: "Luz C", file: "", colors: [] },
              ],
            },
          ],
        },
      ],
    };
    const data = buildSeedMediaData(plan, new Set([1, 4]))!;
    const [luzes, tela] = data.entries.u1;
    expect(data.entries.u1).toHaveLength(2);
    expect(entryTasks(luzes).map((t) => [t.text, t.colors, t.file, t.done])).toEqual([
      ["Luz A", ["azul/ambar"], "", false],
      ["", [], "roteiro-luz.pdf", false],
      ["Luz C", [], "", false],
    ]);
    expect(entryTasks(tela)).toEqual([expect.objectContaining({ text: "Ligar a tela", done: false })]);
    expect(serviceMediaDataSchema.safeParse(data).success).toBe(true);
  });
});

describe("paleta", () => {
  it("cor muito escura (Preto, ou cor livre escura) pede borda clara no tema escuro", async () => {
    const { isVeryDark } = await import("./media-palette");
    expect(isVeryDark("#111111")).toBe(true);
    expect(isVeryDark("#1e1b4b")).toBe(true);
    expect(isVeryDark("#3b82f6")).toBe(false);
    expect(isVeryDark("#ffffff")).toBe(false);
  });
});

describe("pasteTasks (Copiar / Colar do cartão)", () => {
  const t = (id: string, text: string, extra: Partial<import("@/schemas/service-media").MediaTask> = {}) => ({
    id,
    text,
    colors: [],
    file: "",
    done: false,
    ...extra,
  });
  let n = 0;
  const newId = () => `novo-${++n}`;

  it("acrescenta no fim, sem ✓ e com ids novos", () => {
    n = 0;
    const r = pasteTasks([t("a", "Abrir cortina")], [t("x", "Luz azul", { done: true, colors: ["azul"] })], { usesColors: true, newId });
    expect(r.tasks.map((x) => x.text)).toEqual(["Abrir cortina", "Luz azul"]);
    expect(r.added).toEqual([{ id: "novo-1", text: "Luz azul", colors: ["azul"], file: "", done: false }]);
  });

  it("não repete tarefa igual (mesmo texto e arquivo), nem dentro do que foi copiado", () => {
    const r = pasteTasks(
      [t("a", "Luz azul")],
      [t("x", " Luz azul "), t("y", "Luz azul", { file: "fundo.png" }), t("z", "Fumaça"), t("w", "Fumaça")],
      { usesColors: true, newId }
    );
    expect(r.added.map((x) => [x.text, x.file])).toEqual([["Luz azul", "fundo.png"], ["Fumaça", ""]]);
  });

  it("função sem cores: as cores saem", () => {
    const r = pasteTasks([], [t("x", "Slide", { colors: ["vermelho"] })], { usesColors: false, newId });
    expect(r.added[0].colors).toEqual([]);
  });
});

describe("taskSuggestions", () => {
  const s = (text: string, functionId = 1, colors: string[] = [], file = ""): TaskSuggestion => ({ text, colors, file, functionId, where: "x" });
  const pool = [s("Apagar a luz", 1), s("Luz vermelha", 4, ["vermelho"]), s("Luz vermelha", 4, ["vermelho"]), s("Luz azul", 4, ["azul"]), s("Subir a luz", 4)];

  it("acha sem acento e maiúscula, a partir de 2 letras, sem repetir", () => {
    expect(taskSuggestions(pool, "l", { functionId: 4 })).toEqual([]);
    expect(taskSuggestions(pool, "LÚZ", { functionId: null }).map((x) => x.text)).toEqual(["Luz vermelha", "Luz azul", "Apagar a luz", "Subir a luz"]);
  });

  it("primeiro a mesma função, depois o que começa pelo texto; o texto exato não aparece", () => {
    expect(taskSuggestions(pool, "luz", { functionId: 1 }).map((x) => x.text)).toEqual(["Apagar a luz", "Luz vermelha", "Luz azul", "Subir a luz"]);
    expect(taskSuggestions(pool, "luz azul", { functionId: 4 })).toEqual([]);
    expect(taskSuggestions(pool, "luz", { functionId: 4, limit: 2 })).toHaveLength(2);
  });

  it("com o campo vazio, as tarefas da função escolhida", () => {
    expect(taskSuggestions(pool, "", { functionId: 4 }).map((x) => x.text)).toEqual(["Luz vermelha", "Luz azul", "Subir a luz"]);
    expect(taskSuggestions(pool, "  ", { functionId: null })).toEqual([]);
  });
});
