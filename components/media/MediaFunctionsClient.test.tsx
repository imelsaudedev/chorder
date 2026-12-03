import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import MediaFunctionsClient from "./MediaFunctionsClient";

const initial = [
  { id: 1, name: "Áudio", color: "#3b82f6", usesColors: false, order: 0, preferred: [] },
  { id: 4, name: "Luzes", color: "#f59e0b", usesColors: true, order: 1, preferred: [{ userId: null, name: "Ana" }] },
];

let calls: { url: string; method: string; body?: unknown }[];

beforeAll(() => {
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
});

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined });
      if (method === "DELETE" && url.endsWith("/4")) {
        return new Response(JSON.stringify({ error: "Função em uso em alguma liturgia" }), { status: 409 });
      }
      return new Response(JSON.stringify(initial), { status: 200 });
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("MediaFunctionsClient", () => {
  it("lista as funções e usa a rota da Mídia (não a do Admin)", async () => {
    render(<MediaFunctionsClient initialFunctions={initial} />);
    expect(screen.getByText("Áudio")).toBeInTheDocument();
    expect(screen.getByText("usa cores")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome da nova função"), { target: { value: "Palco" } });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar/ }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.url).toBe("/api/media-functions");
    expect(post.body).toMatchObject({ name: "Palco" });
  });

  it("avisa quando a função está em uso e não a remove", async () => {
    render(<MediaFunctionsClient initialFunctions={initial} />);
    fireEvent.click(screen.getByRole("button", { name: "Remover Luzes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("está em uso");
    expect(screen.getByText("Luzes")).toBeInTheDocument();
  });
});
