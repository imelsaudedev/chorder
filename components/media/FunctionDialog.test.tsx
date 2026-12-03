import messages from "@/i18n/messages/pt-BR.json";
import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import FunctionDialog from "./FunctionDialog";

const fn = { id: 4, name: "Luzes", color: "#f59e0b", usesColors: true, order: 3, preferred: [{ userId: null, name: "Caio" }] };

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 200 })));
});

describe("FunctionDialog", () => {
  it("salva nome, cor da paleta e 'usa cores'", async () => {
    const onSave = vi.fn().mockResolvedValue(null);
    const onOpenChange = vi.fn();
    render(<NextIntlClientProvider locale="pt-BR" messages={messages}><FunctionDialog fn={fn} open onOpenChange={onOpenChange} onSave={onSave} /></NextIntlClientProvider>);

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: " Iluminação " } });
    fireEvent.click(screen.getByRole("radio", { name: "Rosa" }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual({
      name: "Iluminação",
      color: "#ec4899",
      usesColors: false,
      preferred: [{ userId: null, name: "Caio" }],
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("aceita uma cor qualquer pelo seletor", async () => {
    const onSave = vi.fn().mockResolvedValue(null);
    render(<NextIntlClientProvider locale="pt-BR" messages={messages}><FunctionDialog fn={fn} open onOpenChange={vi.fn()} onSave={onSave} /></NextIntlClientProvider>);
    fireEvent.change(screen.getByLabelText("Outra cor"), { target: { value: "#123456" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].color).toBe("#123456");
  });

  it("mostra o erro e mantém a janela aberta", async () => {
    const onSave = vi.fn().mockResolvedValue("Função já existe");
    const onOpenChange = vi.fn();
    render(<NextIntlClientProvider locale="pt-BR" messages={messages}><FunctionDialog fn={fn} open onOpenChange={onOpenChange} onSave={onSave} /></NextIntlClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Função já existe");
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
