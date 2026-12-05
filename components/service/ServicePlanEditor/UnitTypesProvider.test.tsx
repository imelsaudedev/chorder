import StageRoteiroItem from "@/components/service/StageMode/StageRoteiroItem";
import { DEFAULT_ITEM_TYPE_SETTINGS, resolveItemTypeSettings } from "@/lib/item-type-settings";
import type { ClientServiceUnit } from "@/prisma/models";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { unitTypesFrom, UnitTypesProvider } from "./UnitTypesProvider";

describe("UnitTypesProvider", () => {
  const settings = resolveItemTypeSettings([
    { type: "FALA", label: "Palavra", hue: null, order: 0 },
    { type: "OUTRO", label: null, hue: null, order: 1 },
  ]);

  it("o nome ajustado no Admin aparece nas telas (ex.: Palco)", () => {
    render(
      <UnitTypesProvider settings={settings}>
        <StageRoteiroItem unit={{ type: "FALA", label: "Boas-vindas", metadata: { speaker: "Ana" } } as unknown as ClientServiceUnit} />
      </UnitTypesProvider>
    );
    expect(screen.getByText("Palavra")).toBeInTheDocument();
  });

  it("ordena os tipos de um perfil pela ordem do Admin", () => {
    const types = unitTypesFrom(settings);
    expect(types.sort(["SONG", "OUTRO", "FALA"])).toEqual(["FALA", "OUTRO", "SONG"]);
    expect(unitTypesFrom(DEFAULT_ITEM_TYPE_SETTINGS).sort(["OUTRO", "SONG"])).toEqual(["SONG", "OUTRO"]);
  });

  it("tipo desconhecido: sem config e com o próprio código como nome", () => {
    const types = unitTypesFrom(settings);
    expect(types.config("TEATRO")).toBeUndefined();
    expect(types.label("TEATRO")).toBe("TEATRO");
  });
});
