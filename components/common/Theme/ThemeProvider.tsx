"use client";

import { DEFAULT_THEME, isTheme, resolveIsDark, Theme, THEME_STORAGE_KEY } from "@/lib/theme";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type ThemeContextValue = { theme: Theme; setTheme: (theme: Theme) => void };

const ThemeContext = createContext<ThemeContextValue>({ theme: DEFAULT_THEME, setTheme: () => {} });

export function useTheme() {
  return useContext(ThemeContext);
}

const MEDIA = "(prefers-color-scheme: dark)";

function applyClass(theme: Theme) {
  const dark = resolveIsDark(theme, window.matchMedia(MEDIA).matches);
  document.documentElement.classList.toggle("dark", dark);
}

/**
 * Troca a classe `dark` sem animar as cores: com milhares de elementos de transição (botões, cartões),
 * a troca inicia ~6 mil transições e deixa o próprio seletor de tema lento. O indicador deslizante do
 * seletor fica de fora para continuar andando.
 */
function switchTheme(theme: Theme) {
  const style = document.createElement("style");
  style.textContent = '*:not([data-slot="sliding-indicator"]),*::before,*::after{transition:none !important}';
  document.head.appendChild(style);
  applyClass(theme);
  void document.body.offsetHeight; // aplica o estilo com as transições desligadas
  requestAnimationFrame(() => requestAnimationFrame(() => style.remove()));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(DEFAULT_THEME);
  const [ready, setReady] = useState(false);
  const userChange = useRef(false);

  // Lê a escolha salva depois da hidratação (o script do <head> já aplicou a classe).
  useEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (isTheme(stored)) setThemeState(stored);
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return; // evita remover a classe do script do <head> antes de ler a escolha salva
    if (userChange.current) {
      userChange.current = false;
      // Deixa o seletor começar a deslizar antes do trabalho pesado de trocar as cores.
      const frame = requestAnimationFrame(() => switchTheme(theme));
      if (theme !== "system") return () => cancelAnimationFrame(frame);
    } else {
      applyClass(theme);
    }
    if (theme !== "system") return;
    const mq = window.matchMedia(MEDIA);
    const onChange = () => applyClass("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme, ready]);

  const setTheme = useCallback((next: Theme) => {
    userChange.current = true;
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
