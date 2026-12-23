import type { ReactNode } from "react";

// Drawn by next/og, which reads inline styles, not the site's stylesheet: the colours are the
// site's dark theme written out.
const BACKGROUND = "#0a0a0a";
const FOREGROUND = "#fafafa";
const MUTED = "#a1a1a1";
const BAR_HEIGHTS = [96, 160, 120, 200, 140, 88, 176];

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
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 16, height: 200 }}>
      {BAR_HEIGHTS.map((height, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing, never reordered
          key={index}
          style={{ width: 28, height, borderRadius: 6, background: FOREGROUND }}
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
