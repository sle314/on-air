import type { ReactNode } from "react";
import {
  MARK_BACKGROUND,
  MARK_BAR_WIDTH,
  MARK_BARS,
  MARK_FOREGROUND,
  MARK_MUTED,
  MARK_SIZE,
} from "@/layout/site-mark";

// Drawn by next/og, which reads inline styles, not the site's stylesheet: the colours are the
// colourful theme's written out, as the icons are.
const BACKGROUND = MARK_BACKGROUND;
const FOREGROUND = MARK_FOREGROUND;
const MUTED = MARK_MUTED;
const MARK = 240;

export function ShareCard({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: BACKGROUND,
        color: FOREGROUND,
      }}
    >
      {children}
    </div>
  );
}

export function ShareBars() {
  const unit = MARK / MARK_SIZE;
  return (
    <div style={{ display: "flex", position: "relative", width: MARK, height: MARK }}>
      {MARK_BARS.map((bar) => (
        <div
          key={bar.x}
          style={{
            position: "absolute",
            left: bar.x * unit,
            top: bar.y * unit,
            width: MARK_BAR_WIDTH * unit,
            height: bar.height * unit,
            borderRadius: (MARK_BAR_WIDTH / 2) * unit,
            background: bar.color,
          }}
        />
      ))}
    </div>
  );
}

export function ShareText({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>{children}</div>;
}

export function ShareTitle({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 88, fontWeight: 700, letterSpacing: -2 }}>{children}</div>;
}

export function ShareDescription({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 40, color: MUTED }}>{children}</div>;
}
