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
  it("16 cores com nome; tocar liga e desliga", () => {
    render(<Harness />);
    expect(screen.getAllByRole("button", { pressed: false }).length).toBeGreaterThanOrEqual(16);
    fireEvent.click(screen.getByRole("button", { name: "Azul-céu" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^ceu$/);
    fireEvent.click(screen.getByRole("button", { name: "Azul-céu" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^$/);
  });

  it("meia/meia: duas cores seguidas viram uma bolinha dividida, removível", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Lima" }));
    fireEvent.click(screen.getByRole("button", { name: "Meia/meia" }));
    expect(screen.getByText("Toque na primeira cor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Azul" }));
    expect(screen.getByText("Agora a segunda cor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Âmbar" }));
    expect(screen.getByRole("status")).toHaveTextContent("lima,azul/ambar");
    fireEvent.click(screen.getByRole("button", { name: "Remover Azul e Âmbar (meia/meia)" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^lima$/);
  });
});
