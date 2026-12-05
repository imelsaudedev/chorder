import type { ClientServiceUnit } from "@/prisma/models";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompactDrawerProvider } from "./compactDrawer";
import { FalaUnitForm } from "./ServiceItemForms";
import { PlanModeProvider } from "./planMode";

const unit = (metadata: object | null = null): ClientServiceUnit =>
  ({ clientId: "u1", type: "FALA", order: 1, label: null, metadata, durationMin: null, semitoneTranspose: 0 }) as never;

function renderFala(compact: boolean, u = unit()) {
  const onUpdate = vi.fn();
  const escapeRef = { current: null as (() => void) | null };
  const form = (
    <PlanModeProvider value="plan">
      <FalaUnitForm unit={u} unitType="FALA" isNew={false} onUpdate={onUpdate} onDiscard={() => {}} onDone={() => {}} />
    </PlanModeProvider>
  );
  render(compact ? <CompactDrawerProvider value={{ escapeRef }}>{form}</CompactDrawerProvider> : form);
  return { onUpdate, escapeRef };
}

describe("gaveta compacta do celular", () => {
  it("fora da gaveta: título com foco automático e descrição como caixa de texto comum", () => {
    renderFala(false);
    expect(screen.getByLabelText("Título")).toHaveFocus();
    expect(screen.getByLabelText("Descrição").tagName).toBe("TEXTAREA");
  });

  it("na gaveta: nenhum campo pega o foco ao abrir e a descrição vira prévia", () => {
    renderFala(true, unit({ description: "Ler o Salmo 23" }));
    expect(screen.getByLabelText("Título")).not.toHaveFocus();
    const preview = screen.getByRole("button", { name: "Descrição" });
    expect(preview).toHaveTextContent("Ler o Salmo 23");
    expect(screen.queryByRole("textbox", { name: "Descrição" })).toBeNull();
  });

  it("tocar na prévia abre a tela de foco já com o cursor no campo; Pronto volta ao formulário", () => {
    renderFala(true, unit({ description: "Ler" }));
    fireEvent.click(screen.getByRole("button", { name: "Descrição" }));

    const area = screen.getByRole("textbox", { name: "Descrição" });
    expect(area).toHaveFocus();
    fireEvent.change(area, { target: { value: "Ler o Salmo 23" } });

    fireEvent.click(screen.getByRole("button", { name: "Pronto" }));
    expect(screen.queryByRole("textbox", { name: "Descrição" })).toBeNull();
    expect(screen.getByRole("button", { name: "Descrição" })).toHaveTextContent("Ler o Salmo 23");
  });

  it("com a tela de foco aberta, o Esc da gaveta fecha só ela", () => {
    const { escapeRef } = renderFala(true);
    expect(escapeRef.current).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Descrição" }));
    expect(escapeRef.current).not.toBeNull();

    act(() => escapeRef.current?.());
    expect(screen.queryByRole("textbox", { name: "Descrição" })).toBeNull();
    expect(escapeRef.current).toBeNull();
  });
});
