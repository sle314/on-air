import Link from "next/link";
import type { ReactNode } from "react";

export function ConcertBandLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm text-muted-foreground hover:underline">
      {children}
    </Link>
  );
}

export function ConcertFacts({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function ConcertSourceLink({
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

export function ConcertNote({ children }: { children: string }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function ConcertSets({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

export function SetHeading({ children }: { children: string }) {
  return <h3 className="text-sm font-medium text-muted-foreground">{children}</h3>;
}
