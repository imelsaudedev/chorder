import { ClientServiceUnit } from "@/prisma/models";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AvisosUnitForm } from "./ServiceItemForms";
import { MediaNotesProvider } from "./mediaNotes";

const unit = {
  clientId: "u1",
  type: "AVISOS",
  label: null,
  durationMin: 5,
  order: 0,
  metadata: { items: [{ id: "x1", text: "Retiro" }, { id: "x2", text: "Agasalho" }] },
} as unknown as ClientServiceUnit;

function renderForm(counts: Record<string, number>) {
  const onUpdate = vi.fn();
  render(
    <MediaNotesProvider value={{ count: (key) => counts[key] ?? 0 }}>
      <AvisosUnitForm unit={unit} isNew={false} onUpdate={onUpdate} onDiscard={() => {}} onDone={() => {}} />
    </MediaNotesProvider>
  );
  return onUpdate;
}

describe("remover aviso com notas da Mídia", () => {
  it("sem notas, remove direto", () => {
    renderForm({});
    fireEvent.click(screen.getByRole("button", { name: "Remover aviso 2" }));
    expect(screen.queryByLabelText("Aviso 2")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("com notas, pede confirmação na linha e só remove ao confirmar", () => {
    renderForm({ "u1#x2": 2 });
    fireEvent.click(screen.getByRole("button", { name: "Remover aviso 2" }));
    expect(screen.getByRole("alert")).toHaveTextContent("2 ações da Mídia");
    expect(screen.getByLabelText("Aviso 2")).toBeInTheDocument(); // ainda está lá

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Aviso 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remover aviso 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Remover mesmo assim" }));
    expect(screen.queryByLabelText("Aviso 2")).toBeNull();
  });
});
