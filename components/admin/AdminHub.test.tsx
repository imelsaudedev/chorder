import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminHub from "./AdminHub";

describe("AdminHub", () => {
  it("lista todas as seções como links", () => {
    render(<AdminHub />);
    expect(screen.getByRole("link", { name: /Pessoas/ })).toHaveAttribute("href", "/admin/users");
    expect(screen.getByRole("link", { name: /Modelos de liturgia/ })).toHaveAttribute("href", "/admin/templates");
    expect(screen.queryByRole("link", { name: /Estatísticas/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Design system/ })).not.toBeInTheDocument();
  });

  it("mostra quantas pessoas novas há, só em Pessoas", () => {
    const { rerender } = render(<AdminHub newUsers={2} />);
    expect(screen.getByText("2 novas")).toBeInTheDocument();
    rerender(<AdminHub newUsers={1} />);
    expect(screen.getByText("1 nova")).toBeInTheDocument();
    rerender(<AdminHub newUsers={0} />);
    expect(screen.queryByText(/nova/)).not.toBeInTheDocument();
  });
});
