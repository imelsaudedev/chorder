import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import FunctionDialog from "./FunctionDialog";

const fn = { id: 4, name: "Luzes", color: "#f59e0b", usesColors: true, order: 3 };

describe("FunctionDialog", () => {
  it("salva nome, cor da paleta e 'usa cores'", async () => {
    const onSave = vi.fn().mockResolvedValue(null);
    const onOpenChange = vi.fn();
    render(<FunctionDialog fn={fn} open onOpenChange={onOpenChange} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: " Iluminação " } });
    fireEvent.click(screen.getByRole("radio", { name: "Rosa" }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual({ name: "Iluminação", color: "#ec4899", usesColors: false });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("aceita uma cor qualquer pelo seletor", async () => {
    const onSave = vi.fn().mockResolvedValue(null);
    render(<FunctionDialog fn={fn} open onOpenChange={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText("Outra cor"), { target: { value: "#123456" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].color).toBe("#123456");
  });

  it("mostra o erro e mantém a janela aberta", async () => {
    const onSave = vi.fn().mockResolvedValue("Função já existe");
    const onOpenChange = vi.fn();
    render(<FunctionDialog fn={fn} open onOpenChange={onOpenChange} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Função já existe");
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
