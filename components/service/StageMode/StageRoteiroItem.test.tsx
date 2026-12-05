import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ClientServiceUnit } from "@/prisma/models";
import { RoteiroTimesContext } from "./roteiroTimes";
import StageRoteiroItem from "./StageRoteiroItem";

const unit = (patch: object) => patch as unknown as ClientServiceUnit;

describe("StageRoteiroItem", () => {
  it("mostra tipo, horário e duração, título, quem faz e conteúdo", () => {
    render(
      <RoteiroTimesContext.Provider value={{ f1: "07:05" }}>
        <StageRoteiroItem
          unit={unit({ clientId: "f1", type: "FALA", label: "Boas-vindas", durationMin: 3, metadata: { speaker: "Ana", description: "Receber os visitantes" } })}
        />
      </RoteiroTimesContext.Provider>
    );
    expect(screen.getByText("Fala")).toBeDefined();
    expect(screen.getByText(/07:05 · 3\smin/)).toBeDefined();
    expect(screen.getByText("Ana")).toBeDefined();
    expect(screen.getByText("Boas-vindas")).toBeDefined();
    expect(screen.getByText("Receber os visitantes")).toBeDefined();
  });

  it("sem título próprio, não repete o tipo", () => {
    render(<StageRoteiroItem unit={unit({ type: "ORACAO", label: null, durationMin: 4, metadata: { speaker: "Hugo" } })} />);
    expect(screen.getAllByText("Oração")).toHaveLength(1);
  });

  it("música mostra o tom no lugar de quem faz, sem horário quando não há plano", () => {
    render(
      <StageRoteiroItem
        unit={unit({
          type: "SONG",
          durationMin: 5,
          semitoneTranspose: 0,
          metadata: { comment: "Começar só com voz" },
          arrangement: { key: "G", name: "", song: { title: "Santo" } },
        })}
      />
    );
    expect(screen.getByText("Música")).toBeDefined();
    expect(screen.getByText("Tom G")).toBeDefined();
    expect(screen.getByText(/^5\smin$/)).toBeDefined();
    expect(screen.getByText("Santo")).toBeDefined();
    expect(screen.getByText("Começar só com voz")).toBeDefined();
  });

  it("música com quem faz: no Palco vêm o tom e quem faz", () => {
    render(
      <StageRoteiroItem
        unit={unit({
          type: "SONG",
          semitoneTranspose: 0,
          metadata: { speaker: "Ana" },
          arrangement: { key: "G", name: "", song: { title: "Santo" } },
        })}
      />
    );
    expect(screen.getByText("Tom G · Ana")).toBeDefined();
  });

  it("Vídeo e Encenação aparecem com o nome do tipo", () => {
    render(<StageRoteiroItem unit={unit({ type: "VIDEO", label: "Testemunho" })} />);
    expect(screen.getByText("Vídeo")).toBeDefined();
    render(<StageRoteiroItem unit={unit({ type: "ENCENACAO", label: "O filho pródigo" })} />);
    expect(screen.getByText("Encenação")).toBeDefined();
  });
});
