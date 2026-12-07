import { describe, expect, it } from "vitest";
import { HOLYRICS_DEFAULT_HOST, normalizeHost, pickHolyricsMatch, sameSongTitle } from "./holyrics";

describe("normalizeHost", () => {
  it("remove protocolo e barras finais", () => {
    expect(normalizeHost("http://192.168.0.5:8091/")).toBe("192.168.0.5:8091");
    expect(normalizeHost("HTTPS://pc-midia:8091//")).toBe("pc-midia:8091");
  });
  it("mantém host simples e apara espaços", () => {
    expect(normalizeHost("  localhost:8091 ")).toBe("localhost:8091");
  });
  it("vazio ou nulo volta ao padrão", () => {
    expect(normalizeHost("")).toBe(HOLYRICS_DEFAULT_HOST);
    expect(normalizeHost("   ")).toBe(HOLYRICS_DEFAULT_HOST);
    expect(normalizeHost(null)).toBe(HOLYRICS_DEFAULT_HOST);
    expect(normalizeHost(undefined)).toBe(HOLYRICS_DEFAULT_HOST);
  });
});

describe("pickHolyricsMatch", () => {
  const results = [
    { id: "1", title: "Te Louvarei (Ao Vivo)" },
    { id: "2", title: "Santo Espírito" },
  ];
  it("título igual, sem caixa, acentos e espaços extras, é exato", () => {
    expect(pickHolyricsMatch("santo  espirito ", results)).toEqual({ id: "2", title: "Santo Espírito", exact: true });
  });
  it("sem título igual, o primeiro resultado vem como sugestão", () => {
    expect(pickHolyricsMatch("Te Louvarei", results)).toEqual({ id: "1", title: "Te Louvarei (Ao Vivo)", exact: false });
  });
  it("sem resultados, nada", () => {
    expect(pickHolyricsMatch("Ousado Amor", [])).toBeNull();
  });
  it("sameSongTitle diferencia títulos diferentes", () => {
    expect(sameSongTitle("Te Louvarei", "Te Louvarei (Ao Vivo)")).toBe(false);
  });
});
