import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { MARK_BAR_WIDTH, MARK_BARS, MARK_SIZE } from "@/layout/site-mark";

export function SiteHeaderBar({ children }: { children: ReactNode }) {
  return <header className="border-b">{children}</header>;
}

export function SiteHeaderRow({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      {children}
    </div>
  );
}

/** Home: the mark and the site's name, with room around them to hit on a phone. */
export function HomeLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link
      {...props}
      className="-mx-2 mr-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-2 font-heading text-lg font-semibold tracking-tight outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}

export function SiteName({ children }: { children: string }) {
  return (
    <span className="colorful:bg-(image:--title-gradient) colorful:bg-clip-text colorful:text-transparent">
      {children}
    </span>
  );
}

export function SiteMark() {
  return (
    <svg
      viewBox={`0 0 ${MARK_SIZE} ${MARK_SIZE}`}
      // Lifted so the bars stand on the name's baseline rather than hang below it.
      className="size-7 shrink-0 -translate-y-[1.5px] fill-current"
      aria-hidden="true"
    >
      {MARK_BARS.map((bar) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={bar.y}
          width={MARK_BAR_WIDTH}
          height={bar.height}
          rx={MARK_BAR_WIDTH / 2}
          className="colorful:fill-(--bar)"
          style={{ "--bar": bar.color } as CSSProperties}
        />
      ))}
    </svg>
  );
}
