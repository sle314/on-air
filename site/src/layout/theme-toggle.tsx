"use client";

import { Menu } from "@base-ui/react/menu";
import type { ThemeLabels } from "@/layout/theme-toggle.helpers";
import {
  ThemeIcon,
  ThemeMenuCheck,
  ThemeMenuItem,
  ThemeMenuPopup,
  ThemeMenuPositioner,
  ThemeMenuTrigger,
  ThemeSwitchArrow,
  ThemeSwitchButton,
  ThemeSwitcher,
} from "@/layout/theme-toggle.style";
import { useThemeToggle } from "@/layout/use-theme-toggle";

/** A click switches to the next theme, which the button shows; the arrow lists them all. */
export function ThemeToggle({
  labels,
  switchLabels,
  chooseLabel,
}: {
  labels: ThemeLabels;
  /** The button's name for each current theme, naming it and the one a click switches to. */
  switchLabels: ThemeLabels;
  chooseLabel: string;
}) {
  const { current, next, switchLabel, toggle, choices, choose } = useThemeToggle(
    labels,
    switchLabels,
  );
  return (
    <ThemeSwitcher>
      <ThemeSwitchButton onClick={toggle} aria-label={switchLabel} title={switchLabel}>
        <ThemeIcon theme={current} />
        <ThemeSwitchArrow />
        <ThemeIcon theme={next} upcoming />
      </ThemeSwitchButton>
      <Menu.Root>
        <ThemeMenuTrigger aria-label={chooseLabel} title={chooseLabel} />
        <Menu.Portal>
          <ThemeMenuPositioner sideOffset={6} align="end" collisionPadding={8}>
            <ThemeMenuPopup>
              <Menu.RadioGroup value={current} onValueChange={choose}>
                {choices.map((choice) => (
                  <ThemeMenuItem key={choice.theme} value={choice.theme}>
                    <ThemeIcon theme={choice.theme} />
                    {choice.label}
                    <ThemeMenuCheck />
                  </ThemeMenuItem>
                ))}
              </Menu.RadioGroup>
            </ThemeMenuPopup>
          </ThemeMenuPositioner>
        </Menu.Portal>
      </Menu.Root>
    </ThemeSwitcher>
  );
}
