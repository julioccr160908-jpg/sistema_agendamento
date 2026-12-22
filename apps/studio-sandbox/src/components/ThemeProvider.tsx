'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { themeToCssVariables, type ThemeConfig } from '../lib/theme';

interface ThemeContextValue {
  theme: ThemeConfig;
  setTheme: (next: ThemeConfig) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: ThemeConfig;
  children: ReactNode;
}) {
  const [theme, setTheme] = useState<ThemeConfig>(initialTheme);

  useEffect(() => {
    const vars = themeToCssVariables(theme);
    const root = document.documentElement;
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }
    root.setAttribute('data-public-theme', theme.themeMode);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme deve ser usado dentro de ThemeProvider');
  }
  return ctx;
}
