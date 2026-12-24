import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function RowLine({ children }: { children: ReactNode }) {
  return <div className="group/row flex flex-wrap items-center gap-3 py-2">{children}</div>;
}

export function RowRank({ digits, children }: { digits: number; children: ReactNode }) {
  return (
    <span
      style={{ width: `${digits}ch` }}
      className="shrink-0 text-right text-sm tabular-nums text-muted-foreground"
    >
      {children}
    </span>
  );
}

export function RowBody({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

export function RowHeading({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-2">{children}</div>;
}

export function RowTitle({ children }: { children: string }) {
  return <span className="font-medium">{children}</span>;
}

export function RowTitleLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="font-medium hover:underline">
      {children}
    </Link>
  );
}

export function RowAt({ children }: { children: string }) {
  return (
    <span className="shrink-0 text-right text-sm tabular-nums text-muted-foreground max-sm:w-20">
      {children}
    </span>
  );
}

export function RowCount({ children }: { children: string }) {
  // On phones a concert's mark takes the count's room, so the title keeps its own.
  return (
    <span className="shrink-0 text-sm tabular-nums text-muted-foreground max-sm:group-has-data-concert-mark/row:hidden">
      {children}
    </span>
  );
}

export function ListenLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="relative flex shrink-0 items-center gap-1 text-sm text-muted-foreground after:absolute after:-inset-[5px] hover:text-foreground hover:underline"
    >
      {children}
    </a>
  );
}

/** The link's word, from wider screens up, so a phone's row keeps room for its title; its name
 * comes from its label everywhere. */
export function ListenText({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="max-sm:hidden">
      {children}
    </span>
  );
}

export function ListenIcon() {
  return <ExternalLink aria-hidden="true" className="size-3.5" />;
}

export function RowDetailLine({ children }: { children: ReactNode }) {
  return <div className="truncate text-sm text-muted-foreground">{children}</div>;
}

export function RowDetailLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:text-foreground hover:underline">
      {children}
    </Link>
  );
}
