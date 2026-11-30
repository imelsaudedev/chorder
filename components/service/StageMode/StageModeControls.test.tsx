import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Mode } from "@/components/config/config";
import StageModeControls from "./StageModeControls";

vi.mock("@/components/config/KeyButtonSet", () => ({
  default: () => <div data-testid="key-button-set" />,
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => ({ chords: "Cifra", lyrics: "Letra", conventions: "Convenções", text: "Texto" })[key] ?? key,
}));

const baseProps = {
  indexLabel: "3/5" as string | null,
  title: "Nada Além do Sangue",
  map: null,
  layoutMode: "scroll" as const,
  onLayoutModeChange: vi.fn(),
  view: "cifras" as const,
  onViewChange: vi.fn(),
  originalKey: "C",
  transpose: 0,
  setTranspose: vi.fn(),
  mode: "chords" as Mode,
  onModeChange: vi.fn(),
  fontSize: 24,
  onFontSizeChange: vi.fn(),
  isScrollEnabled: false,
  scrollSpeedMultiplier: 0.5,
  onTogglePlayback: vi.fn(),
  onSlower: vi.fn(),
  onFaster: vi.fn(),
  onExit: vi.fn(),
};

describe("StageModeControls — música atual", () => {
  it("exibe o contador no formato atual/total e o título da música atual", () => {
    render(<StageModeControls {...baseProps} />);
    expect(screen.getByText("3/5")).toBeDefined();
    expect(screen.getByText("Nada Além do Sangue")).toBeDefined();
  });

  it("sem contador (item do roteiro na tela) mostra só o título", () => {
    render(<StageModeControls {...baseProps} indexLabel={null} title="Oração · Oração inicial" />);
    expect(screen.queryByText("3/5")).toBeNull();
    expect(screen.getByText("Oração · Oração inicial")).toBeDefined();
  });

  it("um botão só troca o layout, mostrando o destino", async () => {
    const user = userEvent.setup();
    const onLayoutModeChange = vi.fn();
    render(<StageModeControls {...baseProps} onLayoutModeChange={onLayoutModeChange} />);
    expect(screen.queryByRole("button", { name: "Rolagem" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Visão geral" }));
    expect(onLayoutModeChange).toHaveBeenCalledWith("overview");
  });

  it("chama onExit ao clicar em sair", async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();
    render(<StageModeControls {...baseProps} onExit={onExit} />);
    await user.click(screen.getByRole("button", { name: /sair do modo palco/i }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe("StageModeControls — configurações (tom + fonte, bandeja única)", () => {
  async function openConfig(props = baseProps) {
    const user = userEvent.setup();
    render(<StageModeControls {...props} />);
    await user.click(screen.getByRole("button", { name: /configurações/i }));
    return user;
  }

  it("não mostra tom nem fonte antes de abrir a bandeja", () => {
    render(<StageModeControls {...baseProps} />);
    expect(screen.queryByTestId("key-button-set")).toBeNull();
    expect(screen.queryByRole("button", { name: "+" })).toBeNull();
  });

  it("abre uma única bandeja com tom e fonte juntos", async () => {
    await openConfig();
    expect(await screen.findByTestId("key-button-set")).toBeDefined();
    expect(screen.getByRole("button", { name: "+" })).toBeDefined();
    expect(screen.getByRole("button", { name: "-" })).toBeDefined();
  });

  it("chama onFontSizeChange com +2 ao aumentar", async () => {
    const onFontSizeChange = vi.fn();
    const user = await openConfig({ ...baseProps, fontSize: 24, onFontSizeChange });
    await user.click(screen.getByRole("button", { name: "+" }));
    expect(onFontSizeChange).toHaveBeenCalledWith(26);
  });

  it("chama onFontSizeChange com -2 ao diminuir", async () => {
    const onFontSizeChange = vi.fn();
    const user = await openConfig({ ...baseProps, fontSize: 24, onFontSizeChange });
    await user.click(screen.getByRole("button", { name: "-" }));
    expect(onFontSizeChange).toHaveBeenCalledWith(22);
  });

  it("diminuir desabilitado no tamanho mínimo (16)", async () => {
    await openConfig({ ...baseProps, fontSize: 16 });
    expect(screen.getByRole("button", { name: "-" })).toBeDisabled();
  });

  it("aumentar desabilitado no tamanho máximo (40)", async () => {
    await openConfig({ ...baseProps, fontSize: 40 });
    expect(screen.getByRole("button", { name: "+" })).toBeDisabled();
  });
});

describe("StageModeControls — rolagem (play separado da velocidade)", () => {
  it("parado: o play traz a velocidade da música no nome, sem mostrá-la", () => {
    render(<StageModeControls {...baseProps} isScrollEnabled={false} scrollSpeedMultiplier={0.75} />);
    const button = screen.getByRole("button", { name: /ligar rolagem \(0\.75x\)/i });
    expect(button).not.toHaveTextContent("0.75x");
  });

  it("rolando: o botão mostra só a velocidade e pausa", () => {
    render(<StageModeControls {...baseProps} isScrollEnabled={true} scrollSpeedMultiplier={0.5} />);
    const button = screen.getByRole("button", { name: /pausar rolagem/i });
    expect(button).toHaveTextContent("0.5x");
  });

  it("play, mais devagar e mais rápido chamam cada um o seu handler", async () => {
    const user = userEvent.setup();
    const onTogglePlayback = vi.fn();
    const onSlower = vi.fn();
    const onFaster = vi.fn();
    render(
      <StageModeControls
        {...baseProps}
        isScrollEnabled
        onTogglePlayback={onTogglePlayback}
        onSlower={onSlower}
        onFaster={onFaster}
      />
    );
    await user.click(screen.getByRole("button", { name: /pausar rolagem/i }));
    await user.click(screen.getByRole("button", { name: /mais devagar/i }));
    await user.click(screen.getByRole("button", { name: /mais rápido/i }));
    expect(onTogglePlayback).toHaveBeenCalledTimes(1);
    expect(onSlower).toHaveBeenCalledTimes(1);
    expect(onFaster).toHaveBeenCalledTimes(1);
  });

  // O jsdom não carrega o CSS: "sumir sem mudar de lugar" é a classe `invisible`.
  const hidden = () =>
    screen
      .getAllByRole("button")
      .filter((el) => el.className.split(" ").includes("invisible"))
      .map((el) => el.getAttribute("aria-label"));

  it("parado: sem − e +; configurações, layout e sair à mostra", () => {
    render(<StageModeControls {...baseProps} />);
    expect(hidden()).toEqual(["Mais devagar", "Mais rápido"]);
  });

  it("rolando: somem só os cantos; − pausa + e o sair ficam", () => {
    render(<StageModeControls {...baseProps} isScrollEnabled />);
    expect(hidden()).toEqual(["Visão geral", "Configurações"]);
  });

  it("desabilita mais devagar na menor velocidade e mais rápido na maior", () => {
    const { rerender } = render(<StageModeControls {...baseProps} isScrollEnabled scrollSpeedMultiplier={0.15} />);
    expect(screen.getByRole("button", { name: /mais devagar/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /mais rápido/i })).toBeEnabled();

    rerender(<StageModeControls {...baseProps} isScrollEnabled scrollSpeedMultiplier={1} />);
    expect(screen.getByRole("button", { name: /mais devagar/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /mais rápido/i })).toBeDisabled();
  });
});

describe("StageModeControls — visão geral", () => {
  const overview = {
    editable: true,
    settings: { columns: 0, fontSize: 0, density: "auto" as const },
    fit: null,
    onChange: vi.fn(),
    position: "2/6",
    canPrev: true,
    canNext: true,
    onPrev: vi.fn(),
    onNext: vi.fn(),
  };

  it("troca o play por anterior/próxima, com a posição entre as telas", async () => {
    const user = userEvent.setup();
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(<StageModeControls {...baseProps} layoutMode="overview" overview={{ ...overview, onPrev, onNext }} />);
    expect(screen.queryByRole("button", { name: /ligar rolagem/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Rolagem" })).toBeDefined();
    expect(screen.getByText("2/6")).toBeDefined();
    await user.click(screen.getByRole("button", { name: /tela anterior/i }));
    await user.click(screen.getByRole("button", { name: /próxima tela/i }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("desabilita anterior na primeira tela e próxima na última", () => {
    render(
      <StageModeControls
        {...baseProps}
        layoutMode="overview"
        overview={{ ...overview, canPrev: false, canNext: false }}
      />
    );
    expect(screen.getByRole("button", { name: /tela anterior/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /próxima tela/i })).toBeDisabled();
  });
});

describe("StageModeControls — controles escondidos", () => {
  it("somem os de baixo; o sair do topo fica", () => {
    render(<StageModeControls {...baseProps} controlsHidden />);
    expect(screen.getByTestId("stage-dock").className).toContain("invisible");
    expect(screen.getByRole("button", { name: /sair do modo palco/i })).toBeDefined();
  });
});

describe("StageModeControls — modo de exibição (Convenções)", () => {
  async function openConfig(props = baseProps) {
    const user = userEvent.setup();
    render(<StageModeControls {...props} />);
    await user.click(screen.getByRole("button", { name: /configurações/i }));
    return user;
  }

  it("a bandeja de configurações mostra os quatro modos, com o atual marcado", async () => {
    await openConfig({ ...baseProps, mode: "conventions" });
    const radios = await screen.findAllByRole("radio", { name: /^(cifra|letra|convenções|texto)$/i });
    expect(radios.map((el) => el.textContent)).toEqual(["Cifra", "Letra", "Convenções", "Texto"]);
    expect(screen.getByRole("radio", { name: "Convenções" })).toHaveAttribute("data-state", "on");
  });

  it("escolher Convenções chama onModeChange('conventions')", async () => {
    const onModeChange = vi.fn();
    const user = await openConfig({ ...baseProps, onModeChange });
    await user.click(await screen.findByRole("radio", { name: "Convenções" }));
    await waitFor(() => expect(onModeChange).toHaveBeenCalledWith("conventions"));
  });
});

describe("StageModeControls — tom do culto", () => {
  it("em outro tom do que o do culto, as configurações avisam e voltam ao do culto", async () => {
    const user = userEvent.setup();
    const setTranspose = vi.fn();
    render(<StageModeControls {...baseProps} transpose={2} cultoTranspose={0} setTranspose={setTranspose} />);
    await user.click(screen.getByRole("button", { name: /configurações/i }));
    await user.click(await screen.findByRole("button", { name: /backToOriginalKey/ }));
    expect(setTranspose).toHaveBeenCalledWith(0);
  });

  it("no tom do culto não mostra o aviso", async () => {
    const user = userEvent.setup();
    render(<StageModeControls {...baseProps} transpose={0} cultoTranspose={0} />);
    await user.click(screen.getByRole("button", { name: /configurações/i }));
    await screen.findByTestId("key-button-set");
    expect(screen.queryByRole("button", { name: /backToOriginalKey/ })).toBeNull();
  });
});

describe("StageModeControls — o que mostrar", () => {
  it("as configurações oferecem Roteiro, Cifras e Tudo", async () => {
    const user = userEvent.setup();
    const onViewChange = vi.fn();
    render(<StageModeControls {...baseProps} onViewChange={onViewChange} />);
    await user.click(screen.getByRole("button", { name: /configurações/i }));
    expect(await screen.findByRole("radio", { name: "Cifras" })).toBeDefined();
    await user.click(screen.getByRole("radio", { name: "Tudo" }));
    // Aplicado depois de o seletor ser desenhado.
    await waitFor(() => expect(onViewChange).toHaveBeenCalledWith("tudo"));
  });

  it("sem músicas não há o que escolher", async () => {
    const user = userEvent.setup();
    render(<StageModeControls {...baseProps} view="roteiro" hasSongs={false} />);
    await user.click(screen.getByRole("button", { name: /configurações/i }));
    await screen.findByText("Tamanho da fonte");
    expect(screen.queryByRole("radio", { name: "Roteiro" })).toBeNull();
  });

  it("no roteiro, o relógio ocupa o lugar do play e não há troca de layout", () => {
    render(<StageModeControls {...baseProps} view="roteiro" />);
    expect(screen.getByRole("timer", { name: "Hora atual" }).textContent).toMatch(/^\d{2}:\d{2}$/);
    expect(screen.queryByRole("button", { name: /ligar rolagem/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Visão geral" })).toBeNull();
    expect(screen.getByRole("button", { name: /sair do modo palco/i })).toBeDefined();
  });

  it("no roteiro, ao sumirem os controles o relógio continua", () => {
    render(<StageModeControls {...baseProps} view="roteiro" controlsHidden />);
    expect(screen.getByTestId("stage-dock").className).not.toMatch(/invisible/);
    expect(screen.getByRole("button", { name: /configurações/i }).parentElement!.className).toMatch(/invisible/);
  });

  it("fora do roteiro não há relógio", () => {
    render(<StageModeControls {...baseProps} view="tudo" />);
    expect(screen.queryByRole("timer")).toBeNull();
  });
});

describe("StageModeControls — mapa no lugar do título", () => {
  it("com o mapa, mostra o mapa numa linha abaixo e mantém título, contador, configurações e sair", () => {
    render(<StageModeControls {...baseProps} map={<div data-testid="mapa" />} />);
    expect(screen.getByTestId("mapa")).toBeDefined();
    expect(screen.getByText("Nada Além do Sangue")).toBeDefined();
    expect(screen.getByText("3/5")).toBeDefined();
    expect(screen.getByRole("button", { name: /configurações/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /sair do modo palco/i })).toBeDefined();
  });
});
