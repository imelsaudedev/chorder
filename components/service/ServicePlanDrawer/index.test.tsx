import messages from "@/i18n/messages/pt-BR.json";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ViewerProvider } from "@/components/auth/ViewerProvider";
import ServicePlanDrawer from "./index";

vi.mock("@/app/api/api-client", () => ({
  useFetchPeople: () => ({ people: [], isLoading: false }),
  useFetchServicesList: () => ({ services: [] }),
  useFetchTemplates: () => ({ templates: [], isLoading: false }),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function renderDrawer(props: Partial<React.ComponentProps<typeof ServicePlanDrawer>> = {}) {
  const onSave = vi.fn(() => false as const);
  render(
    <NextIntlClientProvider locale="pt-BR" messages={messages} timeZone="America/Sao_Paulo">
      <ServicePlanDrawer
        open
        onOpenChange={() => {}}
        onSave={onSave}
        defaultValues={{
          title: "Culto",
          worshipLeader: "Ana Souza",
          leaders: [{ userId: "ana", name: "Ana Souza" }],
          date: new Date(2026, 11, 6, 10, 30),
        }}
        {...props}
      />
    </NextIntlClientProvider>
  );
  return onSave;
}

describe("ServicePlanDrawer (editar dados)", () => {
  it("não pede pregador: ele fica só no item Sermão do roteiro", () => {
    renderDrawer();
    expect(screen.queryByText("Pregador")).toBeNull();
  });

  it("todos os campos da edição têm a mesma altura (44px, h-11) e o mesmo espaçamento entre eles", () => {
    renderDrawer({ defaultValues: { title: "Culto", date: new Date(2026, 11, 6, 10, 30) } });
    const title = screen.getByPlaceholderText(/Título da liturgia/i);
    const date = screen.getByRole("button", { name: /dez/i });
    const time = screen.getByDisplayValue("10:30");
    expect(title.className).toContain("h-11");
    expect(date.className).toContain("h-11");
    expect(time.className).toContain("h-11");
    // o dirigente (campo de pessoas) também tem 44px
    for (const box of document.querySelectorAll("[cmdk-root] > div")) {
      expect((box as HTMLElement).className).toContain("min-h-11");
    }
    // os campos ficam numa coluna com o mesmo vão (gap-5)
    expect(title.closest(".gap-5")).not.toBeNull();
  });

  it("salva título, data e hora e dirigentes na mesma configuração", async () => {
    const onSave = renderDrawer();
    const save = screen.getByRole("button", { name: /salvar/i });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Culto",
        worshipLeader: "Ana Souza",
        leaders: [{ userId: "ana", name: "Ana Souza" }],
      })
    );
    const config = onSave.mock.calls[0] as unknown as [{ date: Date }];
    expect(config[0].date.getHours()).toBe(10);
    expect(config[0].date.getMinutes()).toBe(30);
  });

  it("apagar liturgia fica aqui e pede confirmação", () => {
    const onDelete = vi.fn();
    renderDrawer({ onDelete });
    fireEvent.click(screen.getByRole("button", { name: "Apagar liturgia" }));
    expect(onDelete).not.toHaveBeenCalled();
    const confirm = screen.getByRole("button", { name: "Apagar" });
    // vermelho, sem disputar com o preto padrão da ação
    expect(confirm.className).toContain("bg-destructive");
    expect(confirm.className).not.toContain("bg-primary");
    fireEvent.click(confirm);
    expect(onDelete).toHaveBeenCalled();
  });

  it("sem permissão (onDelete ausente), não há como apagar", () => {
    renderDrawer();
    expect(screen.queryByRole("button", { name: "Apagar liturgia" })).toBeNull();
  });
});

describe("ServicePlanDrawer (nova liturgia)", () => {
  const person = { id: "tiago", name: "Tiago Exemplo", image: null };
  function renderNew(isNew: boolean) {
    render(
      <NextIntlClientProvider locale="pt-BR" messages={messages} timeZone="America/Sao_Paulo">
        <ViewerProvider authenticated roles={["ADMIN"]} person={person}>
          <ServicePlanDrawer
            open
            onOpenChange={() => {}}
            onSave={() => false as const}
            isNew={isNew}
            defaultValues={isNew ? undefined : { title: "Culto", worshipLeader: "Ana Souza", leaders: [{ userId: "ana", name: "Ana Souza" }], date: new Date(2026, 11, 6, 10, 30) }}
          />
        </ViewerProvider>
      </NextIntlClientProvider>
    );
  }

  it("quem está criando já vem como dirigente", () => {
    renderNew(true);
    expect(screen.getByText("Tiago Exemplo")).toBeTruthy();
  });

  it("ao editar, valem os dirigentes do culto, não a pessoa logada", () => {
    renderNew(false);
    expect(screen.getByText("Ana Souza")).toBeTruthy();
    expect(screen.queryByText("Tiago Exemplo")).toBeNull();
  });
});
