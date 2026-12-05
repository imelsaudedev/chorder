import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ItemLink, { linkHref } from "./ItemLink";

describe("linkHref", () => {
  it("só http(s) e www. viram link", () => {
    expect(linkHref("https://youtu.be/abc")).toBe("https://youtu.be/abc");
    expect(linkHref("www.youtube.com/watch?v=1")).toBe("https://www.youtube.com/watch?v=1");
    expect(linkHref("testemunho-ana.mp4")).toBeNull();
    expect(linkHref("javascript:alert(1)")).toBeNull();
    expect(linkHref("https://a.com e mais texto")).toBeNull();
  });
});

describe("ItemLink", () => {
  it("na Mídia o endereço abre em outra aba", () => {
    render(<ItemLink value="https://youtu.be/abc" interactive />);
    const a = screen.getByRole("link", { name: "https://youtu.be/abc" });
    expect(a).toHaveAttribute("href", "https://youtu.be/abc");
    expect(a).toHaveAttribute("target", "_blank");
    expect(a).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("nome de arquivo, ou fora da Mídia, fica como texto", () => {
    const { rerender } = render(<ItemLink value="testemunho.mp4" interactive />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("testemunho.mp4")).toBeInTheDocument();
    rerender(<ItemLink value="https://youtu.be/abc" />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
