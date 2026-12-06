import { ViewerProvider } from "@/components/auth/ViewerProvider";
import messages from "@/i18n/messages/pt-BR.json";
import { ClientService } from "@/prisma/models";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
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

const functions = [
  {
    id: 1,
    name: "Projeção",
    color: "#10b981",
    usesColors: false,
    order: 0,
    preferred: [],
  },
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
            clientId: "u2",
            type: "AVISOS",
            label: null,
            durationMin: 5,
            order: 0,
            metadata: {
              items: [
                { id: "x1", text: "Retiro de jovens" },
                { id: "x2", text: "Campanha do agasalho" },
              ],
            },
          },
        ],
      },
    ],
  },
} as unknown as ClientService;

const note = (id: string, text: string, done = false, file = "") => ({
  id,
  functionId: 1,
  text,
  file,
  colors: [],
  done,
});

let puts: { data: { entries: Record<string, unknown[]> } }[] = [];
let patches: {
  unitClientId: string;
  base: unknown;
  next: { items: { id: string; text: string }[] };
}[] = [];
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
  patches = [];
  stored = {
    data: {
      entries: {
        "u2#x1": [note("n1", "Projetar o cartaz", true, "slide-retiro.png")],
        // aviso removido do Roteiro: as notas ficam em "Removidos do Roteiro"
        "u2#gone": [note("n2", "Vinheta antiga")],
        // item removido do Roteiro
        u9: [note("n3", "Subir o playback")],
        // órfã criada antes de a origem ser registrada: sem label
        u8: [note("n4", "Ação sem origem")],
      },
      crew: [],
      labels: {
        "u2#gone": { title: "Avisos", aviso: "Escola dominical" },
        u9: { title: "Louvor de entrada", aviso: "" },
      },
    },
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/media/comments")) return new Response("[]", { status: 200 });
      if (String(url).startsWith("/api/people"))
        return new Response("[]", { status: 200 });
      if (init?.method === "PUT") {
        const body = JSON.parse(init.body as string);
        puts.push(body);
        stored = { data: body.data, updatedAt: "2026-12-02T00:00:00.000Z" };
        return new Response(JSON.stringify(stored), { status: 200 });
      }
      if (init?.method === "PATCH") {
        const body = JSON.parse(init.body as string);
        patches.push(body);
        return new Response(JSON.stringify({ ...body.next, conflicts: [] }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({ ...stored, functions, people: {} }),
        { status: 200 },
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function renderView() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <ViewerProvider authenticated roles={["MEDIA"]}>
        <NextIntlClientProvider locale="pt-BR" messages={messages}>
          <ServiceMediaView service={service} />
        </NextIntlClientProvider>
      </ViewerProvider>
    </SWRConfig>,
  );
}

describe("avisos na aba Mídia", () => {
  it("lista os avisos do Roteiro, com as notas de cada um e ✓ quando tudo está feito", async () => {
    renderView();
    const list = await screen.findByRole("list", { name: "Avisos" });
    // só os avisos (as tarefas dentro dos cartões também são itens de lista)
    const items = Array.from(list.children) as HTMLElement[];
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Retiro de jovens")).toBeInTheDocument();
    expect(within(items[0]).getByText("Projetar o cartaz")).toBeInTheDocument();
    expect(within(items[0]).getByText("slide-retiro.png")).toBeInTheDocument(); // o arquivo, numa etiqueta
    expect(within(items[0]).getByLabelText("Tudo feito")).toBeInTheDocument();
    // o segundo ainda não tem notas: mostra o número
    expect(within(items[1]).getByText("2")).toBeInTheDocument();
  });

  it("anota num aviso específico (chave item#aviso)", async () => {
    renderView();
    const list = await screen.findByRole("list", { name: "Avisos" });
    const second = list.children[1] as HTMLElement;
    fireEvent.click(within(second).getByRole("button", { name: "Nova ação no aviso 2" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Tarefa 1"), {
      target: { value: "Cartaz na tela" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].data.entries["u2#x2"]).toMatchObject([
      { text: "Cartaz na tela" },
    ]);
    // as notas dos outros avisos seguem intactas
    expect(puts[0].data.entries["u2#x1"]).toHaveLength(1);
    // grava de onde a ação veio, para a seção "Removidos do Roteiro" saber depois
    expect(
      (puts[0].data as unknown as { labels: Record<string, unknown> }).labels["u2#x2"],
    ).toEqual({ title: "Avisos", aviso: "Campanha do agasalho" });
  });

  it("notas de aviso removido ficam em 'Removidos do Roteiro' e só saem ao descartar", async () => {
    renderView();
    const section = await screen.findByRole("region", {
      name: "Removidos do Roteiro",
    });
    expect(within(section).getByText("Vinheta antiga")).toBeInTheDocument();
    // correlaciona com a origem: o aviso (e o item em que estava) e o item removido
    expect(within(section).getByText(/Escola dominical/)).toBeInTheDocument();
    expect(within(section).getByText(/em Avisos/)).toBeInTheDocument();
    expect(within(section).getByText(/Louvor de entrada/)).toBeInTheDocument();
    expect(within(section).getByText(/origem não registrada/)).toBeInTheDocument();
    // descarta só o aviso removido; o item removido continua
    await userEvent.click(
      within(section).getAllByRole("button", { name: "Descartar" })[0],
    );
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(Object.keys(puts[0].data.entries).sort()).toEqual(["u2#x1", "u8", "u9"]);
  });

  it("editar os avisos abre a gaveta com o formulário do Roteiro e grava só ao salvar", async () => {
    renderView();
    await screen.findByRole("list", { name: "Avisos" });
    await userEvent.click(screen.getByRole("button", { name: "Editar avisos" }));
    const dialog = await screen.findByRole("dialog", { name: "Editar avisos" });
    const first = within(dialog).getByLabelText("Aviso 1");
    fireEvent.change(first, { target: { value: "Retiro de jovens (dia 14)" } });
    expect(patches).toHaveLength(0); // nada vai para o culto antes de Salvar
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0].unitClientId).toBe("u2");
    expect(patches[0].next.items[0]).toEqual({
      id: "x1",
      text: "Retiro de jovens (dia 14)",
    });
    expect(patches[0].base).toMatchObject({
      items: [{ id: "x1" }, { id: "x2" }],
      durationMin: 5,
    });
  });
});
