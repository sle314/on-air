import { MARK_BAR_WIDTH, MARK_BARS, MARK_SIZE } from "@/layout/site-mark";

// Drawn by next/og, which reads inline styles: the colours are the site's dark theme.
const BACKGROUND = "#0a0a0a";
const FOREGROUND = "#fafafa";

/** The mark on a full-bleed tile: the system rounds a home-screen icon's corners itself. */
export function AppIconTile({ size }: { size: number }) {
  const unit = size / MARK_SIZE;
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", background: BACKGROUND }}>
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
            background: FOREGROUND,
          }}
        />
      ))}
    </div>
  );
}
