import type { ClientServiceSection } from "@/prisma/models";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import UnitTypeLabel, { TypeColumnProvider } from "./UnitTypeLabel";

const sections = (...types: string[]) =>
  [{ id: "s", units: types.map((type, i) => ({ clientId: `u${i}`, type })) }] as unknown as ClientServiceSection[];

// Os nomes invisíveis empilhados definem a largura da coluna.
const sizers = (el: HTMLElement) =>
  [...el.querySelectorAll(".invisible")].map((n) => n.textContent).sort();

describe("UnitTypeLabel: largura da coluna pelos tipos presentes", () => {
  it("só tipos curtos: a coluna mede pelos nomes deles, sem Encenação", () => {
    const { container } = render(
      <TypeColumnProvider sections={sections("FALA", "AVISOS", "FALA")}>
        <UnitTypeLabel type="FALA" />
      </TypeColumnProvider>
    );
    expect(sizers(container)).toEqual(["Avisos", "Fala"]);
    expect(container.textContent).toContain("Fala");
  });

  it("com Encenação no plano, ela entra na medida de todas as células", () => {
    const { container } = render(
      <TypeColumnProvider sections={sections("FALA", "ENCENACAO")}>
        <UnitTypeLabel type="FALA" />
        <UnitTypeLabel />
      </TypeColumnProvider>
    );
    expect(sizers(container)).toEqual(["Encenação", "Encenação", "Fala", "Fala"]);
  });

  it("sem provedor vale a lista completa", () => {
    const { container } = render(<UnitTypeLabel type="SONG" />);
    expect(sizers(container)).toHaveLength(9);
  });
});
