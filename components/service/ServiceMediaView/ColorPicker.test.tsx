import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import ColorPicker from "./ColorPicker";

function Harness() {
  const [value, setValue] = useState<string[]>([]);
  return (
    <>
      <ColorPicker value={value} onChange={setValue} onClose={() => {}} />
      <output>{value.join(",")}</output>
    </>
  );
}

describe("ColorPicker", () => {
  it("15 cores com nome (com o Preto, sem o Âmbar e o Azul-céu) e a outra cor; tocar liga e desliga", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "Âmbar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Azul-céu" })).toBeNull();
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(15 + 1); // + o botão Meia/meia
    expect(screen.getByLabelText("Outra cor")).toHaveAttribute("type", "color");
    // Branco e Preto são as últimas antes da outra cor
    const names = screen.getAllByRole("button", { pressed: false }).map((b) => b.getAttribute("aria-label")).filter(Boolean);
    expect(names.slice(-2)).toEqual(["Branco", "Preto"]);
    // o Preto ganha borda clara no tema escuro; as cores claras não
    expect(screen.getByRole("button", { name: "Preto" }).className).toContain("dark:border-foreground/70");
    expect(screen.getByRole("button", { name: "Ciano" }).className).not.toContain("dark:border-foreground/70");
    fireEvent.click(screen.getByRole("button", { name: "Preto" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^preto$/);
    fireEvent.click(screen.getByRole("button", { name: "Preto" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^$/);
  });

  it("cores que saíram da escolha continuam aparecendo onde já foram usadas", () => {
    render(<ColorPicker value={["ceu", "ambar"]} onChange={() => {}} onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "Remover Azul-céu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remover Âmbar" })).toBeInTheDocument();
  });

  it("outra cor: a escolhida no seletor do aparelho entra na tarefa (ao fechar o seletor)", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Outra cor"), { target: { value: "#3366FF" } });
    expect(screen.getByRole("status")).toHaveTextContent(/^#3366ff$/);
    expect(screen.getByRole("button", { name: "Remover Cor #3366FF" })).toBeInTheDocument();
  });

  it("meia/meia: duas cores seguidas (a outra cor vale) viram uma bolinha dividida, removível", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Lima" }));
    fireEvent.click(screen.getByRole("button", { name: "Meia/meia" }));
    expect(screen.getByText("Toque na primeira cor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Azul" }));
    expect(screen.getByText("Agora a segunda cor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Laranja" }));
    expect(screen.getByRole("status")).toHaveTextContent("lima,azul/laranja");
    fireEvent.click(screen.getByRole("button", { name: "Remover Azul e Laranja (meia/meia)" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^lima$/);

    fireEvent.click(screen.getByRole("button", { name: "Meia/meia" }));
    fireEvent.click(screen.getByRole("button", { name: "Rosa" }));
    fireEvent.change(screen.getByLabelText("Outra cor"), { target: { value: "#00aa55" } });
    expect(screen.getByRole("status")).toHaveTextContent("lima,rosa/#00aa55");
  });
});
