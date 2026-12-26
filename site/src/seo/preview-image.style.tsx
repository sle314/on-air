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
const ARTWORK = 420;
const MARK = 44;

export function PreviewCard({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 64,
        padding: 72,
        background: BACKGROUND,
        color: FOREGROUND,
      }}
    >
      {children}
    </div>
  );
}

export function PreviewText({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        flex: 1,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {children}
    </div>
  );
}

export function PreviewHeading({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>{children}</div>;
}

export function PreviewKicker({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 32, color: MUTED }}>{children}</div>;
}

export function PreviewTitle({ long, children }: { long: boolean; children: ReactNode }) {
  return (
    <div
      style={{
        display: "block",
        fontSize: long ? 56 : 84,
        lineHeight: 1.1,
        letterSpacing: -1.5,
        lineClamp: 3,
      }}
    >
      {children}
    </div>
  );
}

export function PreviewLine({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "block", fontSize: 40, color: MUTED, lineClamp: 1 }}>{children}</div>
  );
}

export function PreviewFigures({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 28 }}>{children}</div>
  );
}

export function PreviewFigure({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        fontSize: 30,
        padding: "8px 20px",
        borderRadius: 999,
        border: `2px solid ${MUTED}`,
      }}
    >
      {children}
    </div>
  );
}

export function PreviewFoot({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, color: MUTED }}>
      {children}
    </div>
  );
}

export function PreviewMark() {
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

export function PreviewArtwork({ src }: { src: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: next/og draws plain img elements
    // biome-ignore lint/a11y/useAltText: drawn into a picture, never read as a page
    <img
      src={src}
      width={ARTWORK}
      height={ARTWORK}
      style={{ borderRadius: 24, objectFit: "cover" }}
    />
  );
}
