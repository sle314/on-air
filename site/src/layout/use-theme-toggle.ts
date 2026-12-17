import { useSyncExternalStore } from "react";
import { applyTheme, storedTheme, subscribeToTheme } from "@/layout/theme";
import { nextTheme, type ThemeToggleLabels, themeToggleLabel } from "@/layout/theme-toggle.helpers";

export function useThemeToggle(labels: ThemeToggleLabels) {
  const current = useSyncExternalStore(subscribeToTheme, storedTheme, () => "system" as const);
  return {
    current,
    title: labels[current],
    label: themeToggleLabel(labels, current),
    toggle: () => applyTheme(nextTheme(current)),
  };
}
