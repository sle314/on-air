import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function FilterFieldBox({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-0.5 text-sm">{children}</div>;
}

export function FilterFieldHead({ children }: { children: ReactNode }) {
  return <span className="flex items-center justify-between gap-2">{children}</span>;
}

export function FilterFieldLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-muted-foreground text-xs">
      {children}
    </label>
  );
}

export function FilterFieldName({ children }: { children: string }) {
  return <span className="text-muted-foreground text-xs">{children}</span>;
}

export function ClearFilterLink({ href, label }: { href: string; label: string }) {
  return (
    // The ::after box widens the 18px button to a 24px target without taking room.
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      title={label}
      className="relative -my-1 rounded-sm p-0.5 text-muted-foreground after:absolute after:-inset-[3px] hover:bg-muted hover:text-foreground"
    >
      <X aria-hidden className="size-3.5" />
    </Link>
  );
}
