import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTO_HIDE_MS, useAutoHide } from "./useAutoHide";

describe("useAutoHide", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it("esconde depois do tempo, só quando ativo", () => {
    const { result, rerender } = renderHook(({ active }) => useAutoHide(active), { initialProps: { active: false } });
    pass(AUTO_HIDE_MS * 2);
    expect(result.current.hidden).toBe(false);
    rerender({ active: true });
    pass(AUTO_HIDE_MS - 1);
    expect(result.current.hidden).toBe(false);
    pass(1);
    expect(result.current.hidden).toBe(true);
    rerender({ active: false });
    expect(result.current.hidden).toBe(false);
  });

  it("show traz de volta e reinicia o tempo; hide esconde na hora", () => {
    const { result } = renderHook(() => useAutoHide(true));
    act(() => result.current.hide());
    expect(result.current.hidden).toBe(true);
    act(() => result.current.show());
    expect(result.current.hidden).toBe(false);
    pass(AUTO_HIDE_MS - 100);
    act(() => result.current.show());
    pass(AUTO_HIDE_MS - 100);
    expect(result.current.hidden).toBe(false);
    pass(100);
    expect(result.current.hidden).toBe(true);
  });

  it("Tab traz os controles de volta", () => {
    const { result } = renderHook(() => useAutoHide(true));
    pass(AUTO_HIDE_MS);
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" })));
    expect(result.current.hidden).toBe(false);
  });
});
