import { ClientServiceUnit } from "@/prisma/models";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TemplateMediaActions from "./TemplateMediaActions";

const functions = [
  { id: 1, name: "Áudio", color: "#3b82f6", usesColors: false, order: 0, preferred: [] },
  { id: 4, name: "Luzes", color: "#f59e0b", usesColors: true, order: 1, preferred: [] },
];

const unit = (mediaSeed?: ClientServiceUnit["mediaSeed"]) =>
  ({ clientId: "u1", type: "OUTRO", label: "Boas-vindas", order: 1, arrangementId: null, semitoneTranspose: null, mediaSeed }) as ClientServiceUnit;

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(functions), { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

function renderBlock(u: ClientServiceUnit) {
  const onUpdate = vi.fn();
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <TemplateMediaActions unit={u} onUpdate={onUpdate} />
    </SWRConfig>
  );
  return onUpdate;
}

describe("TemplateMediaActions", () => {
  it("sem ações, explica o que acontece", () => {
    renderBlock(unit());
    expect(screen.getByText(/aba Mídia começa vazia neste item/)).toBeInTheDocument();
  });

  it("adiciona uma ação pré-salva (função, texto, arquivo e cores) no item", async () => {
    const onUpdate = renderBlock(unit());
    fireEvent.click(screen.getByRole("button", { name: "Nova ação da Mídia" }));
    const luzes = await screen.findByRole("radio", { name: "Luzes" });
    fireEvent.click(luzes);
    fireEvent.change(screen.getByLabelText("O que fazer"), { target: { value: "Luz roxa no refrão" } });
    fireEvent.change(screen.getByLabelText("Arquivo (opcional)"), { target: { value: "roteiro-luz.pdf" } });
    fireEvent.click(screen.getByRole("button", { name: "Roxo" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith({
      mediaSeed: [{ functionId: 4, text: "Luz roxa no refrão", file: "roteiro-luz.pdf", colors: ["roxo"] }],
    });
  });

  it("edita e remove as que já existem, sem tocar nas outras", async () => {
    const seed = [
      { functionId: 1, text: "Ligar a tela", file: "", colors: [] },
      { functionId: 4, text: "Teste de luzes", file: "", colors: [] },
    ];
    const onUpdate = renderBlock(unit(seed));
    expect(await screen.findByText("Ligar a tela")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Remover ação" })[0]);
    expect(onUpdate).toHaveBeenLastCalledWith({ mediaSeed: [seed[1]] });

    fireEvent.click(screen.getAllByRole("button", { name: "Editar ação" })[1]);
    fireEvent.change(await screen.findByLabelText("O que fazer"), { target: { value: "Teste de luzes (cores)" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onUpdate).toHaveBeenLastCalledWith({ mediaSeed: [seed[0], { ...seed[1], text: "Teste de luzes (cores)" }] });
  });
});
