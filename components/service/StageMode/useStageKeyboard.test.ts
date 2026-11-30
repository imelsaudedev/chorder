import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useStageKeyboard } from "./useStageKeyboard";

function setup(layout: "scroll" | "overview") {
  const onSong = vi.fn();
  const onSpeed = vi.fn();
  const onTogglePlayback = vi.fn();
  renderHook(() => useStageKeyboard({ layout, onSong, onSpeed, onTogglePlayback }));
  return { onSong, onSpeed, onTogglePlayback };
}

describe("useStageKeyboard", () => {
  it.each(["scroll", "overview"] as const)("%s: os três pares de teclas de um pedal trocam de música", (layout) => {
    const { onSong, onSpeed } = setup(layout);
    for (const key of ["ArrowDown", "ArrowRight", "PageDown"]) fireEvent.keyDown(window, { key });
    for (const key of ["ArrowUp", "ArrowLeft", "PageUp"]) fireEvent.keyDown(window, { key });
    expect(onSong.mock.calls).toEqual([[1], [1], [1], [-1], [-1], [-1]]);
    expect(onSpeed).not.toHaveBeenCalled();
  });

  it("pedal segurado (tecla repetida) não pula várias músicas", () => {
    const { onSong } = setup("scroll");
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    expect(onSong).not.toHaveBeenCalled();
  });

  it("rolagem: + e − mudam a velocidade, inclusive com Shift", () => {
    const { onSpeed } = setup("scroll");
    fireEvent.keyDown(window, { key: "+", shiftKey: true });
    fireEvent.keyDown(window, { key: "=" });
    fireEvent.keyDown(window, { key: "-" });
    expect(onSpeed.mock.calls).toEqual([[1], [1], [-1]]);
  });

  it("rolagem: Espaço e Enter ligam e pausam", () => {
    const { onTogglePlayback } = setup("scroll");
    fireEvent.keyDown(window, { key: " " });
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onTogglePlayback).toHaveBeenCalledTimes(2);
  });

  it("com um botão em foco, Espaço e Enter ficam com o botão", () => {
    const { onTogglePlayback } = setup("scroll");
    const button = document.createElement("button");
    document.body.appendChild(button);
    fireEvent.keyDown(button, { key: " " });
    fireEvent.keyDown(button, { key: "Enter" });
    expect(onTogglePlayback).not.toHaveBeenCalled();
    button.remove();
  });

  it("visão geral: não há velocidade nem play", () => {
    const { onSpeed, onTogglePlayback } = setup("overview");
    fireEvent.keyDown(window, { key: "+" });
    fireEvent.keyDown(window, { key: " " });
    expect(onSpeed).not.toHaveBeenCalled();
    expect(onTogglePlayback).not.toHaveBeenCalled();
  });

  it("impede a rolagem nativa quando trata a tecla", () => {
    setup("scroll");
    const event = new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("ignora teclas em campos, janelas e com modificadores", () => {
    const { onSong, onSpeed } = setup("scroll");
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.appendChild(dialog);
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowDown", metaKey: true });
    fireEvent.keyDown(window, { key: "ArrowRight", altKey: true });
    expect(onSong).not.toHaveBeenCalled();
    expect(onSpeed).not.toHaveBeenCalled();
    input.remove();
    dialog.remove();
  });

  it("usa sempre os handlers mais recentes", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ onSong }) => useStageKeyboard({ layout: "scroll", onSong, onSpeed: vi.fn(), onTogglePlayback: vi.fn() }), {
      initialProps: { onSong: first },
    });
    rerender({ onSong: second });
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(1);
  });
});
