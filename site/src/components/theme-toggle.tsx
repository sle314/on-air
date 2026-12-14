"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/i18n";
import { applyTheme, storedTheme, subscribeToTheme, THEMES, type Theme } from "@/lib/theme";

const ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

export function ThemeToggle({ labels }: { labels: Messages["theme"] }) {
  const current = useSyncExternalStore(subscribeToTheme, storedTheme, () => "system" as const);
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length] ?? "system";
  const Icon = ICONS[current];
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => applyTheme(next)}
      aria-label={`${labels.toggle}: ${labels[current]}`}
      title={labels[current]}
    >
      <Icon />
    </Button>
  );
}
