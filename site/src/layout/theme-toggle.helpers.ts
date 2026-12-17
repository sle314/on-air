import { THEMES, type Theme } from "@/layout/theme";

export type ThemeToggleLabels = Record<"toggle" | Theme, string>;

export function nextTheme(current: Theme): Theme {
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length] ?? "system";
}

export function themeToggleLabel(labels: ThemeToggleLabels, current: Theme): string {
  return `${labels.toggle}: ${labels[current]}`;
}
