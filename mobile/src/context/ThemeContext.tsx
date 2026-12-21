import React from "react";
import { useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  DARK_THEME,
  LIGHT_THEME,
  type AppTheme,
  type ThemeMode,
} from "@/theme/tokens";

const THEME_STORAGE_KEY = "spendwise_mobile_theme";

interface ThemeContextValue {
  mode: ThemeMode;
  theme: AppTheme;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = React.useState<ThemeMode>("system");

  React.useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(THEME_STORAGE_KEY)
      .then((stored) => {
        if (
          active &&
          (stored === "light" || stored === "dark" || stored === "system")
        ) {
          setModeState(stored);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const setMode = React.useCallback((next: ThemeMode) => {
    setModeState(next);
    SecureStore.setItemAsync(THEME_STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const isDark =
    mode === "dark" || (mode === "system" && systemScheme === "dark");

  const theme = isDark ? DARK_THEME : LIGHT_THEME;

  const toggleTheme = React.useCallback(() => {
    setMode(isDark ? "light" : "dark");
  }, [isDark, setMode]);

  const value = React.useMemo(
    () => ({ mode, theme, setMode, toggleTheme }),
    [mode, theme, setMode, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useAppTheme must be used within ThemeProvider.");
  }
  return ctx;
}
