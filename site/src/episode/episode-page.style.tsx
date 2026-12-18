import Link from "next/link";
import type { ReactNode } from "react";

export function EpisodeShowLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm text-muted-foreground hover:underline">
      {children}
    </Link>
  );
}

export function EpisodeFacts({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function EpisodeListenLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: string;
}) {
  return (
    <a
      href={href}
      className="hover:underline"
      rel="noopener noreferrer"
      target="_blank"
      aria-label={label}
    >
      {children}
    </a>
  );
}

export function TracklistMessage({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function IncompleteNote({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-sm text-muted-foreground">{children}</p>;
}

export function IncompleteListLink({ children }: { children: string }) {
  return (
    <Link href="/incomplete" className="underline hover:text-foreground">
      {children}
    </Link>
  );
}

export function ApproximateNote({ children }: { children: string }) {
  return <p className="mt-3 text-xs text-muted-foreground">{children}</p>;
}
