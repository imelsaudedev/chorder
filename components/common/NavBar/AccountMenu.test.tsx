import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import AccountMenu from "./AccountMenu";
import GuestMenu from "./GuestMenu";

vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/link", () => ({
  default: ({ children, href, ...p }: any) => <a href={href} {...p}>{children}</a>,
}));
vi.mock("@/components/common/Theme/ThemeProvider", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn() }),
}));

beforeAll(() => {
  // vaul usa a captura de ponteiro, que o jsdom não implementa.
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
});

const user = { name: "John Doe", email: "john@example.com", image: null };

async function open(label = "account") {
  await userEvent.click(screen.getByRole("button", { name: label }));
}

describe("AccountMenu (celular)", () => {
  it("usuário comum: perfil, feedback e sair; sem notificações nem simulação", async () => {
    render(<AccountMenu variant="bottom" user={user} />);
    await open();
    expect(screen.getByRole("link", { name: /myProfile/ })).toHaveAttribute("href", "/profile");
    expect(screen.getByRole("link", { name: /sendFeedback/ })).toHaveAttribute("href", "/feedback");
    expect(screen.getByRole("button", { name: /logout/ })).toBeInTheDocument();
    expect(screen.queryByText("notifications")).not.toBeInTheDocument();
    expect(screen.queryByText("rolePreviewTitle")).not.toBeInTheDocument();
  });

  it("Admin: Notificações leva aos novos cadastros e o ponto aparece na barra", async () => {
    render(<AccountMenu variant="bottom" user={user} isAdmin isRealAdmin unseenCount={2} />);
    expect(screen.getByTestId("account-unseen-dot")).toBeInTheDocument();
    await open();
    expect(screen.getByRole("link", { name: /notifications/ })).toHaveAttribute(
      "href",
      "/admin/users?filter=unseen"
    );
    expect(screen.getByText("rolePreviewTitle")).toBeInTheDocument();
  });

  it("Admin sem novos: sem ponto vermelho", () => {
    render(<AccountMenu variant="bottom" user={user} isAdmin isRealAdmin unseenCount={0} />);
    expect(screen.queryByTestId("account-unseen-dot")).not.toBeInTheDocument();
  });

  it("Admin simulando outro perfil (não Admin): sem Notificações, mas a simulação continua", async () => {
    render(<AccountMenu variant="bottom" user={user} isAdmin={false} isRealAdmin isPreviewing />);
    await open();
    expect(screen.queryByText("notifications")).not.toBeInTheDocument();
    expect(screen.getByText("rolePreviewTitle")).toBeInTheDocument();
  });

  it("a gaveta tem um botão Fechar que a fecha sem executar nada", async () => {
    render(<AccountMenu variant="bottom" user={user} />);
    await open();
    const trigger = screen.getByRole("button", { name: "account", hidden: true });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "close" }));
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("Simular perfis começa recolhido e abre ao tocar", async () => {
    render(<AccountMenu variant="bottom" user={user} isAdmin isRealAdmin />);
    await open();
    expect(screen.queryByRole("checkbox", { name: "roleWorship" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /rolePreviewTitle/ }));
    expect(screen.getByRole("checkbox", { name: "roleWorship" })).toBeInTheDocument();
  });

  it("simulando, o botão de voltar ao perfil real fica dentro da lista aberta", async () => {
    const onApplyRolePreview = vi.fn().mockResolvedValue(undefined);
    render(
      <AccountMenu variant="bottom" user={user} isRealAdmin isPreviewing onApplyRolePreview={onApplyRolePreview} />
    );
    await open();
    expect(screen.queryByRole("button", { name: "rolePreviewReset" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /rolePreviewTitle/ }));
    await userEvent.click(screen.getByRole("button", { name: "rolePreviewReset" }));
    expect(onApplyRolePreview).toHaveBeenCalledWith(null);
  });

  it("Sair chama onSignOut", async () => {
    const onSignOut = vi.fn().mockResolvedValue(undefined);
    render(<AccountMenu variant="bottom" user={user} onSignOut={onSignOut} />);
    await open();
    await userEvent.click(screen.getByRole("button", { name: /logout/ }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});

describe("GuestMenu", () => {
  it("Mais tem Feedback e Tema", async () => {
    render(<GuestMenu variant="bottom" />);
    await open("more");
    expect(screen.getByRole("link", { name: /sendFeedback/ })).toHaveAttribute("href", "/feedback");
    expect(screen.getByRole("group", { name: "theme" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "themeDark" })).toBeInTheDocument();
  });
});
