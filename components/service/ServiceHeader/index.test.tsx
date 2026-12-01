import { ViewerProvider } from "@/components/auth/ViewerProvider";
import messages from "@/i18n/messages/pt-BR.json";
import type { ClientService } from "@/prisma/models";
import type { UserRole } from "@prisma/client";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import ServiceHeader from "./index";

vi.mock("./HolyricsSetlistButton", () => ({ default: () => <button type="button">Holyrics</button> }));
vi.mock("@/components/service/ShareServiceDialog", () => ({ default: () => null }));

const base: ClientService = {
  slug: "culto",
  title: "Culto",
  worshipLeader: "Ana Souza",
  date: new Date(2026, 11, 6, 10, 0),
  isDeleted: false,
  scope: "CHURCH",
  canEdit: true,
  canDelete: true,
  canManageShareLink: true,
  plan: {
    sections: [
      {
        id: "s1",
        type: "CULTO",
        label: "Culto",
        order: 1,
        units: [{ clientId: "u1", type: "SERMAO", order: 1, metadata: { preacher: "Hugo Lima" } }],
      },
    ],
  },
} as unknown as ClientService;

function renderHeader(service: ClientService, roles: UserRole[] = ["MEDIA"]) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={messages} timeZone="America/Sao_Paulo">
      <ViewerProvider authenticated roles={roles}>
        <ServiceHeader service={service} />
      </ViewerProvider>
    </NextIntlClientProvider>
  );
}

describe("ServiceHeader (consulta da liturgia)", () => {
  it("mostra quem dirige e quem prega", () => {
    const { container } = renderHeader(base);
    expect(container).toHaveTextContent("Dirigido por Ana Souza");
    expect(container).toHaveTextContent("Sermão por Hugo Lima");
  });

  it("ações: compartilhar e editar; sem setas de culto anterior/próximo nem menu de apagar", () => {
    renderHeader({ ...base, prevService: { slug: "a", title: "A", date: new Date() } });
    expect(screen.getByRole("button", { name: "Compartilhar" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Editar" })).toHaveAttribute("href", "/services/culto/edit");
    expect(screen.getAllByRole("link")).toHaveLength(2); // voltar e editar
    expect(screen.queryByText("Apagar liturgia")).toBeNull();
  });

  it("Holyrics só para Mídia e Admin, e só em culto da igreja", () => {
    renderHeader(base, ["MEDIA"]).unmount();
    const admin = renderHeader(base, ["ADMIN"]);
    expect(screen.getByRole("button", { name: "Holyrics" })).toBeInTheDocument();
    admin.unmount();
    const worship = renderHeader(base, ["WORSHIP"]);
    expect(screen.queryByRole("button", { name: "Holyrics" })).toBeNull();
    worship.unmount();
    renderHeader({ ...base, scope: "PERSONAL" }, ["ADMIN"]);
    expect(screen.queryByRole("button", { name: "Holyrics" })).toBeNull();
  });

  it("quem só consulta não vê ações; liturgia pessoal diz 'Conduzido por'", () => {
    const { container } = renderHeader(
      { ...base, scope: "PERSONAL", canEdit: false, canManageShareLink: false },
      []
    );
    expect(screen.queryByRole("link", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Compartilhar" })).toBeNull();
    expect(container).toHaveTextContent("Conduzido por Ana Souza");
  });
});
