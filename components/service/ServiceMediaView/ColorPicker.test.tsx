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
  it("15 cores com nome (sem o Âmbar) e a outra cor; tocar liga e desliga", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "Âmbar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Laranja" })).toBeInTheDocument();
    expect(screen.getByLabelText("Outra cor")).toHaveAttribute("type", "color");
    fireEvent.click(screen.getByRole("button", { name: "Azul-céu" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^ceu$/);
    fireEvent.click(screen.getByRole("button", { name: "Azul-céu" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^$/);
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
