import { describe, expect, it } from "vitest";
import { isAdminArea, isEditPage, isListPage } from "./nav-routes";

describe("nav-routes", () => {
  it("edição e criação são tela cheia; modelos só no editor, não na lista", () => {
    for (const path of ["/services/abc/edit", "/songs/abc/edit", "/services/new", "/songs/new", "/admin/templates/new", "/admin/templates/12"]) {
      expect(isEditPage(path), path).toBe(true);
    }
    for (const path of ["/services", "/songs", "/admin", "/admin/templates", "/admin/users", "/songs/categoria/newage"]) {
      expect(isEditPage(path), path).toBe(false);
    }
  });

  it("só as páginas de lista de primeiro nível levam a barra de baixo", () => {
    expect(isListPage("/songs")).toBe(true);
    expect(isListPage("/admin")).toBe(true);
    expect(isListPage("/admin/users")).toBe(false);
    expect(isListPage("/services/abc")).toBe(false);
  });

  it("a área do Admin inclui a tela inicial e as seções, mas não nomes parecidos", () => {
    expect(isAdminArea("/admin")).toBe(true);
    expect(isAdminArea("/admin/templates")).toBe(true);
    expect(isAdminArea("/administrador")).toBe(false);
    expect(isAdminArea("/songs")).toBe(false);
  });
});
