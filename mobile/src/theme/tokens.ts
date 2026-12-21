export type ThemeMode = "light" | "dark" | "system";

export interface AppTheme {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  tabBar: string;
}

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  background: "#F8FAFC",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  border: "#E2E8F0",
  text: "#0F172A",
  textMuted: "#64748B",
  primary: "#059669",
  primaryText: "#FFFFFF",
  primarySoft: "#ECFDF5",
  income: "#059669",
  incomeSoft: "#D1FAE5",
  expense: "#E11D48",
  expenseSoft: "#FFE4E6",
  warning: "#D97706",
  warningSoft: "#FEF3C7",
  info: "#0284C7",
  infoSoft: "#E0F2FE",
  tabBar: "#FFFFFF",
};

export const DARK_THEME: AppTheme = {
  isDark: true,
  background: "#020617",
  surface: "#0F172A",
  surfaceMuted: "#1E293B",
  border: "#1E293B",
  text: "#F8FAFC",
  textMuted: "#94A3B8",
  primary: "#10B981",
  primaryText: "#022C22",
  primarySoft: "rgba(16, 185, 129, 0.16)",
  income: "#34D399",
  incomeSoft: "rgba(16, 185, 129, 0.16)",
  expense: "#FB7185",
  expenseSoft: "rgba(244, 63, 94, 0.16)",
  warning: "#FBBF24",
  warningSoft: "rgba(245, 158, 11, 0.16)",
  info: "#38BDF8",
  infoSoft: "rgba(56, 189, 248, 0.16)",
  tabBar: "#0B1120",
};
