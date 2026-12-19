import Link from "next/link";
import type { ReactNode } from "react";

export function RankedScrollBox({ children }: { children: ReactNode }) {
  return <div className="relative">{children}</div>;
}

export function RankedList({
  scrolls = false,
  children,
}: {
  /** Taller than its box, so it scrolls with room for the fade at its foot. */
  scrolls?: boolean;
  children: ReactNode;
}) {
  return (
    <ol
      className={
        scrolls
          ? "scroll-shown max-h-64 divide-y divide-border/60 pr-2 pb-6"
          : "divide-y divide-border/60"
      }
    >
      {children}
    </ol>
  );
}

export function RankedFade() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-background to-transparent"
    />
  );
}

export function EntryItem({ children }: { children: ReactNode }) {
  return <li className="flex items-center justify-between gap-3 py-1">{children}</li>;
}

export function EntryName({ children }: { children: ReactNode }) {
  return <span className="min-w-0 [&_a]:hover:underline">{children}</span>;
}

export function EntryValue({ children }: { children: ReactNode }) {
  return <span className="shrink-0 text-right text-muted-foreground tabular-nums">{children}</span>;
}

export function SongNameLine({ children }: { children: ReactNode }) {
  return <span className="block">{children}</span>;
}

export function SongCredit({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

export function EpisodeLink({
  href,
  hint,
  children,
}: {
  href: string;
  hint: string;
  children: string;
}) {
  return (
    <Link href={href} title={hint} className="tabular-nums">
      {children}
    </Link>
  );
}
