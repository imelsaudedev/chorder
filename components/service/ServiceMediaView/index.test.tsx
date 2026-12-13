import userEvent from "@testing-library/user-event";
import { ViewerProvider } from "@/components/auth/ViewerProvider";
import messages from "@/i18n/messages/pt-BR.json";
import { NextIntlClientProvider } from "next-intl";
import { ClientService } from "@/prisma/models";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SWRConfig } from "swr";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import ServiceMediaView from "./index";
import { withTasks } from "@/lib/media-tasks";
import { DEFAULT_MEDIA_LAYOUT, type MediaLayout } from "./mediaLayout";

const toastMock = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastMock }));

const functions = [
  { id: 1, name: "Áudio", color: "#3b82f6", usesColors: false, order: 0, preferred: [] },
  { id: 4, name: "Luzes", color: "#f59e0b", usesColors: true, order: 1, preferred: [{ userId: null, name: "Ana" }] },
];

const service = {
  slug: "culto-1",
  date: new Date("2026-12-06T10:00:00"),
  plan: {
    startTime: "10:00",
    sections: [
      {
        id: "s1",
        label: "Louvor",
        units: [
          {
            clientId: "u1",
            type: "FALA",
            label: "Abertura",
            durationMin: 5,
            order: 0,
            metadata: { speaker: "Pr. João", description: "Recepção e avisos iniciais" },
          },
        ],
      },
    ],
  },
} as unknown as ClientService;

const entry = {
  id: "e1",
  file: "",
  functionId: 1,
  text: "Subir o microfone",
  colors: [],
  done: false,
};

let puts: unknown[] = [];

// Comentários em memória, como o servidor: quem envia é "Você" (mine); os de outros vêm de `serverComments`.
type FakeComment = { id: number; taskId: string; body: string; createdAt: string; editedAt: string | null; author: { id: string | null; name: string; image: null }; mine: boolean; canDelete: boolean };
let serverComments: FakeComment[] = [];
let nextCommentId = 100;
function commentsApi(url: string, init?: RequestInit): Response {
  const method = init?.method ?? "GET";
  const id = Number(url.split("/").pop());
  if (method === "GET") return new Response(JSON.stringify(serverComments), { status: 200 });
  if (method === "POST") {
    const { taskId, body } = JSON.parse(init!.body as string);
    const c: FakeComment = { id: nextCommentId++, taskId, body, createdAt: new Date().toISOString(), editedAt: null, author: { id: "me", name: "Você", image: null }, mine: true, canDelete: true };
    serverComments = [...serverComments, c];
    return new Response(JSON.stringify(c), { status: 201 });
  }
  if (method === "PATCH") {
    const { body } = JSON.parse(init!.body as string);
    serverComments = serverComments.map((c) => (c.id === id ? { ...c, body, editedAt: new Date().toISOString() } : c));
    return new Response(JSON.stringify(serverComments.find((c) => c.id === id)), { status: 200 });
  }
  serverComments = serverComments.filter((c) => c.id !== id);
  return new Response(null, { status: 204 });
}
let stored: { data: unknown; updatedAt: string | null };

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  window.matchMedia ??= ((q: string) => ({
    matches: true,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as never;
});

beforeEach(() => {
  puts = [];
  serverComments = [];
  stored = {
    data: {
      entries: { u1: [entry] },
      crew: [{ functionId: 1, userId: null, name: "Caio" }],
    },
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/media/comments")) return commentsApi(String(url), init);
      if (String(url).startsWith("/api/people"))
        return new Response("[]", { status: 200 });
      if (init?.method === "PUT") {
        const body = JSON.parse(init.body as string);
        puts.push(body);
        stored = { data: body.data, updatedAt: "2026-12-02T00:00:00.000Z" };
        return new Response(JSON.stringify(stored), { status: 200 });
      }
      return new Response(JSON.stringify({ ...stored, functions }), {
        status: 200,
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function renderView(roles: ("MEDIA" | "WORSHIP")[], crewOpen = false, layout?: MediaLayout) {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <ViewerProvider authenticated roles={roles}>
        <NextIntlClientProvider locale="pt-BR" messages={messages}>
          <ServiceMediaView
            service={service}
            crewOpen={crewOpen}
            onCrewOpenChange={() => {}}
            layout={layout}
          />
        </NextIntlClientProvider>
      </ViewerProvider>
    </SWRConfig>,
  );
}

describe("ServiceMediaView", () => {
  it("mostra a nota; a Mídia vê os botões de edição", async () => {
    renderView(["MEDIA"]);
    expect(await screen.findByText("Subir o microfone")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Nova ação/ }),
    ).toBeInTheDocument();
    // Editar direto na tira (a partir de sm); Remover, Copiar e Colar ficam no menu ⋮
    expect(screen.getByRole("button", { name: "Editar Áudio" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remover Áudio" })).toBeNull();
    expect(screen.getByRole("button", { name: "Mais ações de Áudio" })).toBeInTheDocument();
    // duração sob o horário e quem está na equipe da função (foto no cartão; o nome, para leitor de tela)
    expect(screen.getByText("5 min")).toBeInTheDocument();
    // no celular, horário e duração numa linha acima do título (as colunas da linha do tempo somem)
    expect(screen.getByText("10:00 · 5 min")).toBeInTheDocument();
    // quem faz (do Roteiro) aparece abaixo do título; a descrição não
    expect(screen.getByText("Pr. João")).toBeInTheDocument();
    expect(screen.queryByText("Recepção e avisos iniciais")).toBeNull();
    expect(screen.getByText("Equipe: Caio")).toBeInTheDocument();
  });

  it("o Louvor só lê: nada de botões de edição", async () => {
    renderView(["WORSHIP"]);
    expect(await screen.findByText("Subir o microfone")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nova ação/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Mais ações/ })).toBeNull();
  });

  it("remove e marca como feito, gravando com o updatedAt lido", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    fireEvent.click(screen.getByRole("checkbox", { name: "Subir o microfone: marcar como feita" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({ updatedAt: "2026-12-01T00:00:00.000Z" });
    expect(
      (puts[0] as { data: { entries: { u1: { done: boolean }[] } } }).data
        .entries.u1[0].done,
    ).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Mais ações de Áudio" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Remover/ }));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect((puts[1] as { data: { entries: object } }).data.entries).toEqual({});
  });

  it("filtra por várias funções sem esconder a programação", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    const luzes = screen.getByRole("button", { name: "Luzes" });
    fireEvent.click(luzes);
    expect(luzes).toHaveAttribute("aria-pressed", "true");
    // some a nota de Áudio, mas o item do roteiro continua na tela
    expect(screen.queryByText("Subir o microfone")).toBeNull();
    expect(screen.getByText("Abertura")).toBeInTheDocument();
    // marcar também Áudio traz a nota de volta (seleção múltipla)
    fireEvent.click(screen.getByRole("button", { name: "Áudio" }));
    expect(screen.getByText("Subir o microfone")).toBeInTheDocument();
    // desmarcar tudo = ver tudo
    fireEvent.click(luzes);
    fireEvent.click(screen.getByRole("button", { name: "Áudio" }));
    expect(screen.getByText("Subir o microfone")).toBeInTheDocument();
  });

  it("a função no cartão é só informativa, para todos (trocar fica na gaveta de Editar)", async () => {
    const { unmount } = renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    expect(screen.queryByRole("button", { name: /Função: Áudio/ })).toBeNull();
    expect(within(screen.getByTestId("media-entry")).getByText("Áudio")).toBeInTheDocument();
    unmount();
    renderView(["WORSHIP"]);
    await screen.findByText("Subir o microfone");
    expect(within(screen.getByTestId("media-entry")).getByText("Áudio")).toBeInTheDocument();
  });

  it("adiciona uma nota de Luzes com cores", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    fireEvent.click(screen.getByRole("button", { name: /Nova ação/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Luzes" }));
    fireEvent.change(within(dialog).getByLabelText("Tarefa 1"), {
      target: { value: "Fundo escuro" },
    });
    // as cores ficam num seletor aberto pela própria tarefa
    fireEvent.click(within(dialog).getByRole("button", { name: "Cores da tarefa 1" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Roxo" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Azul" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const list = (
      puts[0] as {
        data: {
          entries: {
            u1: { text: string; colors: string[]; functionId: number; tasks: unknown[] }[];
          };
        };
      }
    ).data.entries.u1;
    expect(list[1]).toMatchObject({
      // formato atual: a tarefa com as cores
      tasks: [{ text: "Fundo escuro", colors: ["roxo", "azul"], done: false }],
      // espelho no formato anterior, para o código antigo (rollback)
      text: "Fundo escuro",
      colors: ["roxo", "azul"],
      functionId: 4,
    });
  });

  it("uma ação pode ter texto e arquivo; só o arquivo também vale, e vazia não", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    fireEvent.click(screen.getByRole("button", { name: /Nova ação/ }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Salvar" });
    expect(save).toBeDisabled(); // sem texto nem arquivo
    // o arquivo é da tarefa, pelo clipe
    fireEvent.click(within(dialog).getByRole("button", { name: "Arquivo da tarefa 1" }));
    fireEvent.change(within(dialog).getByLabelText("Arquivo da tarefa 1 (só o nome)"), { target: { value: "slide-retiro.png" } });
    expect(save).toBeEnabled(); // só o arquivo vale
    fireEvent.change(within(dialog).getByLabelText("Tarefa 1"), { target: { value: "Projetar o cartaz" } });
    fireEvent.click(save);
    await waitFor(() => expect(puts).toHaveLength(1));
    const list = (puts[0] as { data: { entries: { u1: { text: string; file: string; functionId: number; tasks: unknown[] }[] } } }).data.entries.u1;
    // ação nova sugere a função que o item ainda não tem (Luzes; Áudio já existe)
    expect(list[1]).toMatchObject({
      functionId: 4,
      tasks: [{ text: "Projetar o cartaz", file: "slide-retiro.png" }],
      text: "Projetar o cartaz",
      file: "slide-retiro.png",
    });
    // o cartão mostra o texto e o arquivo (etiqueta)
    expect(await screen.findByText("Projetar o cartaz")).toBeInTheDocument();
    expect(screen.getByText("slide-retiro.png")).toBeInTheDocument();
  });

  it("ação salva antes do arquivo opcional (sem o campo file) ainda aparece", async () => {
    stored = {
      data: { entries: { u1: [{ id: "old", kind: "note", functionId: 1, text: "Ação antiga", colors: [], done: false }] }, crew: [] },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    renderView(["MEDIA"]);
    expect(await screen.findByText("Ação antiga")).toBeInTheDocument();
  });

  it("equipe do dia: a Mídia escolhe pessoas, o Louvor só lê", async () => {
    const { unmount } = renderView(["MEDIA"], true);
    const dialog = await screen.findByRole("dialog", { name: "Equipe do dia" });
    expect(
      within(dialog).getAllByPlaceholderText("Escolher pessoa").length,
    ).toBeGreaterThan(0);
    expect(within(dialog).getByText("Caio")).toBeInTheDocument();
    unmount();

    renderView(["WORSHIP"], true);
    const readOnly = await screen.findByRole("dialog", {
      name: "Equipe do dia",
    });
    expect(within(readOnly).getByText("Caio")).toBeInTheDocument();
    expect(
      within(readOnly).queryByPlaceholderText("Escolher pessoa"),
    ).toBeNull();
    expect(within(readOnly).getByText("Ninguém indicado")).toBeInTheDocument();
  });
});

describe("ServiceMediaView: tarefas e ordem", () => {
  type Saved = { data: { entries: { u1: { id: string; text: string; done: boolean; tasks?: { id: string; done: boolean }[] }[] } } };
  const lastPut = () => puts[puts.length - 1] as Saved;

  it("ação com várias tarefas: progresso e ✓ por tarefa; a ação só fica feita com todas", async () => {
    stored = {
      data: {
        entries: {
          u1: [
            {
              ...entry,
              functionId: 4,
              text: "Subir playback · Baixar luz",
              tasks: [
                { id: "t1", text: "Subir playback", colors: ["azul/ambar"], done: true },
                { id: "t2", text: "Baixar luz", colors: [], done: false },
              ],
            },
          ],
        },
        crew: [],
      },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    renderView(["MEDIA"]);
    expect(await screen.findByRole("checkbox", { name: "Subir playback: marcar como pendente" })).toBeChecked();
    expect(screen.getByRole("img", { name: "Azul e Âmbar (meia/meia)" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Baixar luz: marcar como feita" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const saved = lastPut().data.entries.u1[0];
    expect(saved.tasks!.map((t) => t.done)).toEqual([true, true]);
    expect(saved.done).toBe(true); // espelho: todas feitas
  });

  it("um cartão por função no item: o dado antigo (várias da mesma função) aparece e é gravado junto", async () => {
    const a = { ...entry, id: "a", text: "BIANCA", functionId: 4, colors: ["verde" as const] };
    const b = { ...entry, id: "b", text: "Banda completa" };
    const c = { ...entry, id: "c", text: "adol 1 ?", functionId: 4, colors: ["rosa" as const] };
    stored = { data: { entries: { u1: [a, b, c] }, crew: [] }, updatedAt: "2026-12-01T00:00:00.000Z" };
    renderView(["MEDIA"]);
    await screen.findByText("BIANCA");
    // dois cartões (Luzes e Áudio), na ordem gravada; o de Luzes com as duas tarefas
    const cards = screen.getAllByTestId("media-entry");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText("BIANCA")).toBeInTheDocument();
    expect(within(cards[0]).getByText("adol 1 ?")).toBeInTheDocument();
    expect(within(cards[1]).getByText("Banda completa")).toBeInTheDocument();

    // marcar uma tarefa grava o cartão já junto
    fireEvent.click(within(cards[0]).getByRole("checkbox", { name: "adol 1 ?: marcar como feita" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const saved = lastPut().data.entries.u1;
    expect(saved.map((e) => e.id)).toEqual(["a", "b"]);
    expect(saved[0].tasks!.map((t) => t.done)).toEqual([false, true]);
  });

  it("nova ação numa função que o item já tem entra como tarefa no cartão dela", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    fireEvent.click(screen.getByRole("button", { name: /Nova ação/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Áudio" }));
    fireEvent.change(within(dialog).getByLabelText("Tarefa 1"), { target: { value: "Testar retorno" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const saved = lastPut().data.entries.u1;
    expect(saved).toHaveLength(1);
    expect(saved[0].tasks!.map((t) => (t as unknown as { text: string }).text)).toEqual(["Subir o microfone", "Testar retorno"]);
  });

  it("reordena as tarefas do cartão (Alt+↑, como o arrastar)", async () => {
    stored = {
      data: {
        entries: {
          u1: [
            {
              ...entry,
              tasks: [
                { id: "t1", text: "Primeira", colors: [], file: "", done: false },
                { id: "t2", text: "Segunda", colors: [], file: "", done: false },
              ],
            },
          ],
        },
        crew: [],
      },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    renderView(["MEDIA"]);
    const second = (await screen.findByText("Segunda")).closest("li")!;
    fireEvent.keyDown(second, { key: "ArrowUp", altKey: true });
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(lastPut().data.entries.u1[0].tasks!.map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("remover um cartão tem Desfazer, que o devolve no mesmo lugar", async () => {
    const a = { ...entry, id: "a", text: "Banda completa" };
    const b = { ...entry, id: "b", text: "BIANCA", functionId: 4 };
    stored = { data: { entries: { u1: [a, b] }, crew: [] }, updatedAt: "2026-12-01T00:00:00.000Z" };
    toastMock.mockClear();
    renderView(["MEDIA"]);
    await screen.findByText("BIANCA");
    await userEvent.click(screen.getByRole("button", { name: "Mais ações de Áudio" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Remover/ }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(lastPut().data.entries.u1.map((e) => e.id)).toEqual(["b"]);

    const [message, options] = toastMock.mock.calls.at(-1)! as [string, { action: { label: string; onClick: () => void } }];
    expect(message).toBe("Áudio removido deste item");
    expect(options.action.label).toBe("Desfazer");
    options.action.onClick();
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(lastPut().data.entries.u1.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("na gaveta, avisa quando as cores vão sair e quando as tarefas vão para outro cartão", async () => {
    const luz = { ...entry, id: "l", functionId: 4, text: "Fundo escuro", colors: ["roxo" as const] };
    stored = { data: { entries: { u1: [entry, luz] }, crew: [] }, updatedAt: "2026-12-01T00:00:00.000Z" };
    renderView(["MEDIA"]);
    await screen.findByText("Fundo escuro");
    fireEvent.click(screen.getByRole("button", { name: "Editar Luzes" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("status")).toBeNull();
    fireEvent.click(within(dialog).getByRole("radio", { name: "Áudio" }));
    const notice = within(dialog).getByRole("status");
    expect(notice).toHaveTextContent("Este item já tem um cartão de Áudio: as tarefas vão para ele.");
    expect(notice).toHaveTextContent("Áudio não usa cores: as cores das tarefas saem ao salvar.");
  });

  it("reordena os cartões (Mover para depois, Alt+setas); com filtro, os escondidos ficam no lugar", async () => {
    const audio = { ...entry, id: "a", text: "Banda completa" };
    const luz = { ...entry, id: "l", text: "Fundo escuro", functionId: 4 };
    const outra = { ...entry, id: "x", text: "Câmera aberta", functionId: 9 };
    stored = { data: { entries: { u1: [audio, luz, outra] }, crew: [] }, updatedAt: "2026-12-01T00:00:00.000Z" };
    renderView(["MEDIA"]);
    await screen.findByText("Fundo escuro");

    const first = screen.getAllByTestId("media-entry")[0];
    fireEvent.pointerDown(within(first).getByRole("button", { name: /Mais ações/ }), { button: 0, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Mover para depois" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(lastPut().data.entries.u1.map((e) => e.id)).toEqual(["l", "a", "x"]);

    // Filtro em Áudio e Luzes: o cartão escondido (função 9) fica no lugar.
    fireEvent.click(screen.getByRole("button", { name: "Áudio" }));
    fireEvent.click(screen.getByRole("button", { name: "Luzes" }));
    const cards = screen.getAllByTestId("media-entry");
    expect(cards).toHaveLength(2);
    fireEvent.keyDown(cards[1], { key: "ArrowLeft", altKey: true });
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(lastPut().data.entries.u1.map((e) => e.id)).toEqual(["a", "l", "x"]);
  });

  it("pré-culto: vários itens com título e duração, em sequência até o culto, cada um com as suas ações", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    expect(screen.getByRole("button", { name: "Adicionar pós-culto" })).toBeInTheDocument();

    // primeiro item
    fireEvent.click(screen.getByRole("button", { name: "Adicionar pré-culto" }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Título"), { target: { value: "Passagem de som" } });
    fireEvent.change(within(dialog).getByLabelText("Duração"), { target: { value: "30" } });
    // o culto começa às 10:00: o único item vai das 09:30 às 10:00
    expect(within(dialog).getByRole("status")).toHaveTextContent("Das 09:30 às 10:00.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(puts).toHaveLength(1));

    // segundo item, pelo "+ Item" do divisor: entra depois e empurra o primeiro para antes
    const section = await screen.findByRole("region", { name: "Pré-culto" });
    fireEvent.click(within(section).getByRole("button", { name: "Novo item do pré-culto" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Título"), { target: { value: "Ensaio de luz" } });
    fireEvent.change(within(dialog).getByLabelText("Duração"), { target: { value: "15" } });
    expect(within(dialog).getByRole("status")).toHaveTextContent("Das 09:45 às 10:00.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(puts).toHaveLength(2));
    const extras = (puts[1] as { data: { extras: { pre: { title: string; durationMin: number }[] } } }).data.extras;
    expect(extras.pre.map((i) => [i.title, i.durationMin])).toEqual([
      ["Passagem de som", 30],
      ["Ensaio de luz", 15],
    ]);

    // cada item é uma linha com horário em sequência e "Mídia"
    const som = within(section).getByRole("group", { name: "Passagem de som" });
    const luz = within(section).getByRole("group", { name: "Ensaio de luz" });
    expect(within(som).getByText("09:15")).toBeInTheDocument();
    expect(within(luz).getByText("09:45")).toBeInTheDocument();
    expect(within(luz).getAllByText("Mídia").length).toBeGreaterThan(0);

    // as ações entram no item, na chave dele, e não aparecem como removidas
    fireEvent.click(within(luz).getByRole("button", { name: "Nova ação em Ensaio de luz" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Tarefa 1"), { target: { value: "Testar a mesa" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(3));
    const entries = (puts[2] as { data: { entries: Record<string, { text: string }[]>; extras: { pre: { id: string }[] } } }).data;
    expect(entries.entries[`@${entries.extras.pre[1].id}`]).toEqual([expect.objectContaining({ text: "Testar a mesa" })]);
    expect(screen.queryByRole("region", { name: "Removidos do Roteiro" })).toBeNull();
  });

  it("editar o título e remover um item do pré-culto (com Desfazer, no mesmo lugar)", async () => {
    const acao = { ...entry, id: "p", text: "Passagem de som" };
    stored = {
      data: {
        entries: { u1: [entry], "@p1": [acao] },
        crew: [],
        extras: { pre: [{ id: "p1", title: "Som", durationMin: 20 }, { id: "p2", title: "Luz", durationMin: 10 }], pos: [] },
      },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    toastMock.mockClear();
    renderView(["MEDIA"]);
    await screen.findByText("Passagem de som");

    fireEvent.click(screen.getByRole("button", { name: "Editar Som" }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Título"), { target: { value: "Passagem de som" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const renamed = (puts[0] as { data: { extras: { pre: { title: string }[] } } }).data.extras.pre;
    expect(renamed.map((i) => i.title)).toEqual(["Passagem de som", "Luz"]);

    fireEvent.click(await screen.findByRole("button", { name: "Editar Passagem de som" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remover item" }));
    await waitFor(() => expect(puts).toHaveLength(2));
    const removed = puts[1] as { data: { entries: Record<string, unknown>; extras: { pre: { id: string }[] } } };
    expect(removed.data.extras.pre.map((i) => i.id)).toEqual(["p2"]);
    expect(removed.data.entries["@p1"]).toBeUndefined();

    const [, options] = toastMock.mock.calls.at(-1)! as [string, { action: { onClick: () => void } }];
    options.action.onClick();
    await waitFor(() => expect(puts).toHaveLength(3));
    const restored = puts[2] as { data: { entries: Record<string, unknown[]>; extras: { pre: { id: string }[] } } };
    expect(restored.data.extras.pre.map((i) => i.id)).toEqual(["p1", "p2"]);
    expect(restored.data.entries["@p1"]).toHaveLength(1);
  });

  it("quem só lê não vê os botões de criar pré e pós-culto", async () => {
    renderView(["WORSHIP"]);
    await screen.findByText("Subir o microfone");
    expect(screen.queryByRole("button", { name: /Adicionar pr|Adicionar p/ })).toBeNull();
  });

  it("comentar uma tarefa: o balão abre a conversa, Enter envia e a tarefa ganha o marcador", async () => {
    renderView(["MEDIA"]);
    await screen.findByText("Subir o microfone");
    fireEvent.click(screen.getByRole("button", { name: "Comentar Subir o microfone" }));
    const reply = await screen.findByLabelText("Escrever comentário");
    fireEvent.change(reply, { target: { value: "Microfone 3 falhando" } });
    fireEvent.keyDown(reply, { key: "Enter" });
    expect(await screen.findByText("Microfone 3 falhando")).toBeInTheDocument();
    expect(serverComments).toEqual([expect.objectContaining({ taskId: "e1-1", body: "Microfone 3 falhando" })]);
    // (aqui a conversa abre na gaveta, que esconde o resto da página para leitor de tela: por isso `hidden`)
    expect(await screen.findByRole("button", { name: "1 comentário em Subir o microfone. Abrir a conversa", hidden: true })).toBeInTheDocument();
  });

  it("só quem escreveu edita; quem escreveu (ou o Admin) apaga, com confirmação", async () => {
    serverComments = [
      { id: 1, taskId: "e1-1", body: "Comentário da Ana", createdAt: new Date().toISOString(), editedAt: null, author: { id: "ana", name: "Ana", image: null }, mine: false, canDelete: false },
      { id: 2, taskId: "e1-1", body: "Meu comentário", createdAt: new Date().toISOString(), editedAt: null, author: { id: "me", name: "Você", image: null }, mine: true, canDelete: true },
    ];
    renderView(["MEDIA"]);
    fireEvent.click(await screen.findByRole("button", { name: "2 comentários em Subir o microfone. Abrir a conversa" }));
    await screen.findByText("Comentário da Ana");
    // Editar e Apagar ficam no menu ⋯, que só existe no comentário de quem pode (o da Ana não tem)
    expect(screen.queryByRole("button", { name: "Ações do comentário de Ana" })).toBeNull();
    const openMenu = () => fireEvent.keyDown(screen.getByRole("button", { name: "Ações do comentário de Você" }), { key: "Enter" });
    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Editar comentário"), { target: { value: "Meu comentário (corrigido)" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.getByText("Meu comentário (corrigido)")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText(/editado/)).toBeInTheDocument());

    openMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Apagar" }));
    expect(await screen.findByText("Apagar este comentário?")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(screen.queryByText("Meu comentário (corrigido)")).toBeNull());
    expect(serverComments.map((c) => c.id)).toEqual([1]);
  });

  it("remover tarefas na gaveta tem Desfazer, que as devolve no mesmo lugar (com as conversas, presas ao id)", async () => {
    stored = {
      data: {
        entries: { u1: [{ ...entry, tasks: [{ id: "t1", text: "Primeira", colors: [], file: "", done: false }, { id: "t2", text: "Segunda", colors: [], file: "", done: true }] }] },
        crew: [],
      },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    toastMock.mockClear();
    renderView(["MEDIA"]);
    await screen.findByText("Segunda");
    fireEvent.click(screen.getByRole("button", { name: "Editar Áudio" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remover a tarefa 1" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(lastPut().data.entries.u1[0].tasks!.map((t) => t.id)).toEqual(["t2"]);

    const [message, options] = toastMock.mock.calls.at(-1)! as [string, { action: { onClick: () => void } }];
    expect(message).toBe("Tarefa removida");
    options.action.onClick();
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(lastPut().data.entries.u1[0].tasks!.map((t) => [t.id, t.done])).toEqual([
      ["t1", false],
      ["t2", true],
    ]);
  });

  it("Copiar tarefas de um cartão e Colar na gaveta de uma ação nova, para ajustar antes de salvar", async () => {
    const a = withTasks({ ...entry, id: "a", functionId: 4 }, [
      { id: "t1", text: "Luz vermelha", colors: ["vermelho"], file: "", done: true },
      { id: "t2", text: "Fumaça", colors: [], file: "", done: false },
    ]);
    stored = {
      data: { entries: { u1: [a] }, crew: [], extras: { pre: [{ id: "p1", title: "Som", durationMin: 20 }], pos: [] } },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    type Saved = { data: { entries: Record<string, { id: string; functionId: number; tasks?: { id: string; text: string; done: boolean; colors: string[] }[] }[]> } };
    const lastPut = () => puts[puts.length - 1] as Saved;
    renderView(["MEDIA"]);
    await screen.findByText("Luz vermelha");
    // Sem nada copiado, a gaveta não tem Colar
    fireEvent.click(screen.getByRole("button", { name: "Nova ação em Som" }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: /^Colar/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await userEvent.click(screen.getByRole("button", { name: "Mais ações de Luzes" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Copiar tarefas/ }));
    // O menu não tem mais Colar
    await userEvent.click(screen.getByRole("button", { name: "Mais ações de Luzes" }));
    expect(screen.queryByRole("menuitem", { name: /Colar/ })).toBeNull();
    await userEvent.keyboard("{Escape}");

    fireEvent.click(screen.getByRole("button", { name: "Nova ação em Som" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Colar 2 tarefas de Luzes · Abertura" }));
    // A função e as tarefas vêm do cartão copiado; dá para mudar antes de salvar
    expect(within(dialog).getByRole("radio", { name: "Luzes" })).toBeChecked();
    expect(within(dialog).getByLabelText("Tarefa 1")).toHaveValue("Luz vermelha");
    expect(within(dialog).getByLabelText("Tarefa 2")).toHaveValue("Fumaça");
    expect(within(dialog).queryByRole("button", { name: /^Colar/ })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Tarefa 1"), { target: { value: "Luz azul" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const [card] = lastPut().data.entries["@p1"];
    expect(card.functionId).toBe(4);
    expect(card.tasks!.map((t) => [t.text, t.done, t.colors])).toEqual([
      ["Luz azul", false, ["vermelho"]],
      ["Fumaça", false, []],
    ]);
    expect(card.tasks!.map((t) => t.id)).not.toContain("t1");
    // O original não muda
    expect(lastPut().data.entries.u1[0].tasks!.map((t) => t.text)).toEqual(["Luz vermelha", "Fumaça"]);
  });


  it("Ao digitar uma tarefa, sugere as já escritas na liturgia e preenche texto e cores", async () => {
    const a = withTasks({ ...entry, id: "a", functionId: 4 }, [
      { id: "t1", text: "Luz vermelha na plateia", colors: ["vermelho"], file: "", done: true },
    ]);
    stored = {
      data: { entries: { u1: [a] }, crew: [], extras: { pre: [{ id: "p1", title: "Som", durationMin: 20 }], pos: [] } },
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    type Saved = { data: { entries: Record<string, { functionId: number; tasks?: { text: string; done: boolean; colors: string[] }[] }[]> } };
    renderView(["MEDIA"]);
    await screen.findByText("Luz vermelha na plateia");
    fireEvent.click(screen.getByRole("button", { name: "Nova ação em Som" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Luzes" }));
    const field = within(dialog).getByLabelText("Tarefa 1");
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: "l" } });
    expect(within(dialog).queryByRole("listbox")).toBeNull();
    fireEvent.change(field, { target: { value: "plateia" } });
    const option = within(within(dialog).getByRole("listbox")).getByRole("option", { name: /Luz vermelha na plateia/ });
    expect(option).toHaveTextContent("Luzes · Abertura");
    // Esc fecha só a lista (a gaveta continua aberta)
    fireEvent.keyDown(field, { key: "Escape" });
    expect(within(dialog).queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "plateia " } });
    // Setas e Enter escolhem
    fireEvent.keyDown(field, { key: "ArrowDown" });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(field).toHaveValue("Luz vermelha na plateia");
    expect(within(dialog).queryByRole("listbox")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Cores da tarefa 1 (1)" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    const [card] = (puts[0] as Saved).data.entries["@p1"];
    expect(card.tasks!.map((t) => [t.text, t.done, t.colors])).toEqual([["Luz vermelha na plateia", false, ["vermelho"]]]);
  });

  it("Layout: sem caixas de seleção a tarefa só se lê; sem horário, quem faz e nomes dos tipos", async () => {
    const a = withTasks({ ...entry, id: "a", functionId: 4 }, [
      { id: "t1", text: "Luz azul", colors: [], file: "", done: true },
    ]);
    stored = { data: { entries: { u1: [a] }, crew: [] }, updatedAt: "2026-12-01T00:00:00.000Z" };
    renderView(["MEDIA"], false, { ...DEFAULT_MEDIA_LAYOUT, checkboxes: false, times: false, people: false, typeLabels: false, columns: "one" });
    const text = await screen.findByText("Luz azul");
    expect(screen.queryByRole("checkbox")).toBeNull();
    // Feita, mas sem a caixa não fica riscada, e tocar no texto não marca
    expect(text.className).not.toContain("line-through");
    fireEvent.click(text);
    expect(puts).toHaveLength(0);
    expect(screen.queryByText("Pr. João")).toBeNull();
    expect(screen.queryByText("10:00")).toBeNull();
    expect(screen.queryByText("Fala")).toBeNull();
    expect(document.querySelector("[data-sort-list^='media-cards-']")!.className).not.toContain("grid-cols-2");
  });
});
