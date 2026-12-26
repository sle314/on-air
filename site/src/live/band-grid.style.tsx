import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function BandTiles({ scrolls, children }: { scrolls: boolean; children: ReactNode }) {
  return (
    <ul
      className={cn(
        "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        scrolls && "max-h-[26rem] overflow-y-auto overscroll-contain p-0.5",
      )}
    >
      {children}
    </ul>
  );
}

export function BandTileBox({ children }: { children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-lg bg-card p-2 ring-1 ring-border transition-colors hover:bg-muted">
      {children}
    </li>
  );
}

export function BandTileBody({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

export function BandTileName({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="block truncate font-medium hover:underline">
      {children}
    </Link>
  );
}

export function BandTileFacts({ children }: { children: string }) {
  return <span className="block truncate text-xs text-muted-foreground">{children}</span>;
}
