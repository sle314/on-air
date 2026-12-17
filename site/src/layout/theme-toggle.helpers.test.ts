import { describe, expect, it } from "vitest";
import { nextTheme, themeToggleLabel } from "@/layout/theme-toggle.helpers";

describe("nextTheme", () => {
  it("cycles system, light, dark and back to system", () => {
    expect(nextTheme("system")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
  });
});

describe("themeToggleLabel", () => {
  it("names the toggle and the current theme", () => {
    const labels = { toggle: "Theme", system: "System", light: "Light", dark: "Dark" };
    expect(themeToggleLabel(labels, "dark")).toBe("Theme: Dark");
  });
});
