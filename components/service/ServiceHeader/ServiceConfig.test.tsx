import ServiceConfigProvider from "@/components/config/ServiceConfig";
import messages from "@/i18n/messages/pt-BR.json";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import ServiceConfig from "./ServiceConfig";

function renderConfig() {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={messages}>
      <ServiceConfigProvider>
        <ServiceConfig />
      </ServiceConfigProvider>
    </NextIntlClientProvider>
  );
}

describe("Layout das Cifras", () => {
  it("clicar em qualquer botão, inclusive no já marcado, não quebra nem desmarca", () => {
    renderConfig();
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBeGreaterThan(0);
    for (const radio of radios) {
      fireEvent.click(radio);
      // de novo, já marcado: continua marcado
      fireEvent.click(radio);
      expect(radio).toHaveAttribute("aria-checked", "true");
    }
    // cada grupo segue com exatamente um marcado
    for (const group of screen.getAllByRole("group")) {
      const checked = group.querySelectorAll('[role="radio"][aria-checked="true"]');
      if (group.querySelector('[role="radio"]')) expect(checked).toHaveLength(1);
    }
    // os botões de + e − da fonte também
    for (const button of screen.getAllByRole("button")) fireEvent.click(button);
  });
});
