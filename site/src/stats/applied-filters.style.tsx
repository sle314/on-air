import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function AppliedList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="flex flex-wrap items-center gap-2">
      {children}
    </ul>
  );
}

export function ShowChip({ children }: { children: string }) {
  return (
    <li className="inline-flex h-7 items-center rounded-full bg-muted px-3 font-medium text-sm">
      {children}
    </li>
  );
}

export function FilterChip({ children }: { children: ReactNode }) {
  return (
    <li className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-background pr-1 pl-3 text-sm">
      {children}
    </li>
  );
}

export function RemoveFilterLink({ href, label }: { href: string; label: string }) {
  return (
    // The ::after box widens the 20px button to a 32px target without taking room.
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      title={label}
      className="relative grid size-5 place-items-center rounded-full text-muted-foreground after:absolute after:-inset-1.5 hover:bg-muted hover:text-foreground"
    >
      <X aria-hidden className="size-3" />
    </Link>
  );
}

export function ClearAllItem({ href, children }: { href: string; children: string }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        className="ml-1 text-muted-foreground text-sm underline hover:text-foreground"
      >
        {children}
      </Link>
    </li>
  );
}
