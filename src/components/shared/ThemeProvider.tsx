"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type FolioTheme = "dark" | "paper";

interface ThemeContextValue {
  theme: FolioTheme;
  toggleTheme: () => void;
  setTheme: (t: FolioTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<FolioTheme>("dark");

  useEffect(() => {
    const saved = window.localStorage.getItem("folio-theme");
    if (saved === "paper" || saved === "dark") {
      setThemeState(saved);
      document.documentElement.setAttribute("data-theme", saved);
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }, []);

  const setTheme = (t: FolioTheme) => {
    setThemeState(t);
    window.localStorage.setItem("folio-theme", t);
    document.documentElement.setAttribute("data-theme", t);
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
