import { useSyncExternalStore } from "react";
import { applyTheme, DEFAULT_THEME, storedTheme, subscribeToTheme, THEMES } from "@/layout/theme";
import { nextTheme, type ThemeLabels } from "@/layout/theme-toggle.helpers";

export function useThemeToggle(labels: ThemeLabels, switchLabels: ThemeLabels) {
  const current = useSyncExternalStore(subscribeToTheme, storedTheme, () => DEFAULT_THEME);
  return {
    current,
    next: nextTheme(current),
    switchLabel: switchLabels[current],
    toggle: () => applyTheme(nextTheme(current)),
    choices: THEMES.map((theme) => ({ theme, label: labels[theme] })),
    choose: (value: unknown) => {
      const chosen = THEMES.find((theme) => theme === value);
      if (chosen) applyTheme(chosen);
    },
  };
}
