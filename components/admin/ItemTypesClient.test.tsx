import { DEFAULT_ITEM_TYPE_SETTINGS } from "@/lib/item-type-settings";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ItemTypesClient from "./ItemTypesClient";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

afterEach(() => vi.restoreAllMocks());

describe("Admin → Tipos de item", () => {
  it("lista os 9 tipos e o Salvar só liga com alteração", () => {
    render(<ItemTypesClient initial={DEFAULT_ITEM_TYPE_SETTINGS} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    // Outro não tem seletor de tom
    expect(screen.queryByLabelText("Tom da cor de Outro")).toBeNull();
  });

  it("renomeia, troca o tom, reordena e grava a lista inteira", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify(DEFAULT_ITEM_TYPE_SETTINGS), { status: 200 })
    );
    render(<ItemTypesClient initial={DEFAULT_ITEM_TYPE_SETTINGS} />);

    fireEvent.change(screen.getByLabelText("Nome do tipo Fala"), { target: { value: "Palavra" } });
    fireEvent.change(screen.getByLabelText("Tom da cor de Palavra"), { target: { value: "200" } });
    fireEvent.click(screen.getByRole("button", { name: "Subir Palavra" }));

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.items[0]).toEqual({ type: "FALA", label: "Palavra", hue: 200 });
    expect(body.items[1].type).toBe("SONG");
    expect(body.items).toHaveLength(9);
  });

  it("nome vazio impede salvar e avisa", () => {
    render(<ItemTypesClient initial={DEFAULT_ITEM_TYPE_SETTINGS} />);
    fireEvent.change(screen.getByLabelText("Nome do tipo Música"), { target: { value: " " } });
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    expect(screen.getByText("Todo tipo precisa de um nome.")).toBeInTheDocument();
  });

  it("Padrão volta nome e tom do tipo", () => {
    render(<ItemTypesClient initial={DEFAULT_ITEM_TYPE_SETTINGS} />);
    fireEvent.change(screen.getByLabelText("Nome do tipo Vídeo"), { target: { value: "Filme" } });
    fireEvent.click(screen.getByRole("button", { name: "Restaurar o padrão de Filme" }));
    expect(screen.getByLabelText("Nome do tipo Vídeo")).toHaveValue("Vídeo");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });
});
