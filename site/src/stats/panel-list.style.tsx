import Link from "next/link";
import type { ReactNode } from "react";

export function PanelRows({ children }: { children: ReactNode }) {
  return <ol className="space-y-1">{children}</ol>;
}

export function PanelRowItem({ children }: { children: ReactNode }) {
  return <li className="flex items-baseline justify-between gap-3">{children}</li>;
}

export function PanelSongName({ children }: { children: ReactNode }) {
  return <span className="min-w-0">{children}</span>;
}

export function PanelSongLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:underline">
      {children}
    </Link>
  );
}

export function PanelByline({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

export function PanelEpisodeLink({
  href,
  hint,
  children,
}: {
  href: string;
  hint?: string;
  children: string;
}) {
  return (
    <Link href={href} title={hint} className="tabular-nums hover:underline">
      {children}
    </Link>
  );
}

export function PanelRowValue({ children }: { children: string }) {
  return <span className="shrink-0 text-muted-foreground tabular-nums">{children}</span>;
}
