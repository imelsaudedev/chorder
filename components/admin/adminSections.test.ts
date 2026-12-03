import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS } from "./adminSections";

describe("adminSections", () => {
  it("cada seção tem um endereço próprio, dentro do Admin", () => {
    const hrefs = ADMIN_SECTIONS.map((s) => s.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const s of ADMIN_SECTIONS) {
      expect(s.href.startsWith("/admin/"), s.href).toBe(true);
    }
  });

  it("Estatísticas e Design system ficam fora do menu (as páginas continuam existindo)", () => {
    const hrefs = ADMIN_SECTIONS.map((s) => s.href);
    expect(hrefs).not.toContain("/admin/stats");
    expect(hrefs).not.toContain("/design-system");
  });

  it("não deixa de fora nenhuma página que hoje existe", () => {
    const hrefs = ADMIN_SECTIONS.map((s) => s.href);
    for (const href of ["/admin/users", "/admin/templates", "/admin/tags", "/admin/catalogo", "/admin/holyrics", "/admin/embeddings", "/admin/funcoes-midia"]) {
      expect(hrefs).toContain(href);
    }
  });
});
