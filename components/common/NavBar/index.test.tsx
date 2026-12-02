import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import NavBar from "./index";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({ usePathname: () => "/songs" }));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/hooks/useBottomNavVisible", () => ({ useBottomNavVisible: () => false }));

describe("NavBar", () => {
  it("visitante: Liturgias some, não há Feedback solto e há Entrar e o menu Mais", () => {
    render(<NavBar isAuthenticated={false} accountSidebar={<span>mais</span>} />);
    expect(screen.queryByText("services")).not.toBeInTheDocument();
    expect(screen.queryByText("feedback")).not.toBeInTheDocument();
    expect(screen.getByText("songs")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /signIn/ })).toHaveAttribute("href", "/login");
    expect(screen.getByText("mais")).toBeInTheDocument();
  });

  it("logado: Liturgias aparece como link, sem Entrar", () => {
    render(<NavBar isAuthenticated accountSidebar={<span>conta</span>} />);
    expect(screen.getByRole("link", { name: /services/ })).toHaveAttribute("href", "/services");
    expect(screen.queryByText("signIn")).not.toBeInTheDocument();
    expect(screen.getByText("conta")).toBeInTheDocument();
  });

  it("o atalho Admin leva a /admin e só aparece para Admin", () => {
    const { rerender } = render(<NavBar isAuthenticated isAdmin={false} />);
    expect(screen.queryByText("admin")).not.toBeInTheDocument();
    rerender(<NavBar isAuthenticated isAdmin />);
    expect(screen.getByRole("link", { name: /admin/ })).toHaveAttribute("href", "/admin");
  });
});
