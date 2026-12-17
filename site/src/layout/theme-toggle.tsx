"use client";

import type { ThemeToggleLabels } from "@/layout/theme-toggle.helpers";
import { ThemeIcon } from "@/layout/theme-toggle.style";
import { useThemeToggle } from "@/layout/use-theme-toggle";
import { Button } from "@/shared/ui/button";

export function ThemeToggle({ labels }: { labels: ThemeToggleLabels }) {
  const { current, title, label, toggle } = useThemeToggle(labels);
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={label} title={title}>
      <ThemeIcon theme={current} />
    </Button>
  );
}
