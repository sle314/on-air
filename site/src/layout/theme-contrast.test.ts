import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const THEME_BLOCKS = { light: ":root", dark: ".dark", colorful: ".colorful" };
// Each text colour with the background it is read on.
const TEXT_ON = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["primary-foreground", "primary"],
  ["secondary-foreground", "secondary"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "background"],
  ["accent-foreground", "accent"],
] as const;
// WCAG AA for body text.
const READABLE = 4.5;

function tokens(selector: string): Map<string, string> {
  const start = CSS.indexOf(`\n${selector} {`);
  const block = CSS.slice(start, CSS.indexOf("\n}", start));
  const pairs = [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)];
  return new Map(pairs.map(([, name = "", value = ""]) => [name, value]));
}

function linearFromSrgb(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/** Linear sRGB of an `oklch(L C H)` or `#rrggbb` colour, clipped to the screen's gamut. */
function linearRgb(color: string): [number, number, number] {
  const hex = color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  if (hex) {
    const [r, g, b] = hex.slice(1).map((part) => linearFromSrgb(Number.parseInt(part, 16) / 255));
    return [r ?? 0, g ?? 0, b ?? 0];
  }
  const oklch = color.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  if (!oklch) throw new Error(`not an opaque oklch or hex colour: ${color}`);
  const [lightness, chroma, hue] = oklch.slice(1).map(Number) as [number, number, number];
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (channel: number) => Math.min(1, Math.max(0, channel));
  return [
    clip(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clip(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clip(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

function contrast(first: string, second: string): number {
  const luminance = (color: string) => {
    const [r, g, b] = linearRgb(color);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe.each(Object.entries(THEME_BLOCKS))("the %s theme", (_, selector) => {
  const colors = tokens(selector);
  it.each(TEXT_ON)("keeps %s readable on %s", (text, background) => {
    expect(contrast(colors.get(text) ?? "", colors.get(background) ?? "")).toBeGreaterThanOrEqual(
      READABLE,
    );
  });
});
