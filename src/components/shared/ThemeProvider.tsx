"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

export type FolioTheme = "dark" | "paper";

interface ThemeContextValue {
  theme: FolioTheme;
  toggleTheme: () => void;
  setTheme: (t: FolioTheme) => void;
}

const THEME_STORAGE_KEY = "folio-theme";
const THEME_CHANGE_EVENT = "folio-theme-change";

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  setTheme: () => {},
});

function applyThemeToDocument(t: FolioTheme) {
  const root = document.documentElement;
  root.setAttribute("data-theme", t);
  root.classList.toggle("dark", t === "dark");
  root.style.colorScheme = t === "dark" ? "dark" : "light";
}

function subscribeTheme(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

function getClientThemeSnapshot(): FolioTheme {
  return window.localStorage.getItem(THEME_STORAGE_KEY) === "paper" ? "paper" : "dark";
}

function getServerThemeSnapshot(): FolioTheme {
  return "dark";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot,
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = (t: FolioTheme) => {
    window.localStorage.setItem(THEME_STORAGE_KEY, t);
    applyThemeToDocument(t);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "paper" : "dark");
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useFolioTheme() {
  return useContext(ThemeContext);
}
