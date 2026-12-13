import messages from "@/i18n/messages/pt-BR.json";
import type { ServiceLeaderEntry } from "@/lib/service-leaders";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import PeopleField from "./index";

vi.mock("@/app/api/api-client", () => ({
  useFetchPeople: () => ({ people: [{ id: "ana", name: "Ana Souza", image: "/ana.png" }], isLoading: false }),
}));

// O AvatarImage do Radix só aparece depois de a imagem carregar, o que não acontece no jsdom: aqui vira um <img>.
vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  AvatarImage: ({ src }: { src: string }) => <img data-testid="photo" src={src} alt="" />,
  AvatarFallback: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function Harness({ initial = [], images }: { initial?: ServiceLeaderEntry[]; images?: Record<string, string | null> }) {
  const [value, setValue] = useState(initial);
  return (
    <NextIntlClientProvider locale="pt-BR" messages={messages}>
      <PeopleField value={value} onChange={setValue} placeholder="Buscar" images={images} />
    </NextIntlClientProvider>
  );
}

describe("PeopleField: foto no chip", () => {
  it("mostra a foto de quem foi escolhido na hora, antes de salvar", () => {
    render(<Harness />);
    fireEvent.focus(screen.getByRole("combobox"));
    // na lista, a foto da opção; depois de escolher, a do chip
    fireEvent.click(screen.getByRole("option", { name: /Ana Souza/ }));
    const photos = screen.getAllByTestId("photo");
    expect(photos.at(-1)).toHaveAttribute("src", "/ana.png");
    expect(screen.getByRole("button", { name: /Ana Souza/ }).closest("span")!.querySelector("img")).toHaveAttribute("src", "/ana.png");
  });

  it("mostra a foto de quem já estava salvo quando a tela a conhece", () => {
    render(<Harness initial={[{ userId: "caio", name: "Caio" }]} images={{ caio: "/caio.png" }} />);
    expect(screen.getByTestId("photo")).toHaveAttribute("src", "/caio.png");
  });
});
