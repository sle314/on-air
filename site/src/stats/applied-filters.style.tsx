import type { ReactNode } from "react";

export function AppliedBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-2">{children}</div>;
}

export function AppliedList({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    // Focusable only from code: it takes focus from a link that removes itself.
    <ul
      id={id}
      tabIndex={-1}
      aria-label={label}
      className="flex flex-wrap items-center gap-2 rounded-md outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4"
    >
      {children}
    </ul>
  );
}

export function ShowChip({ children }: { children: string }) {
  return (
    <li className="inline-flex min-h-7 max-w-full items-center rounded-full bg-muted px-3 py-0.5 font-medium text-sm">
      {children}
    </li>
  );
}

export function FilterChip({ children }: { children: ReactNode }) {
  return (
    <li className="inline-flex min-h-7 max-w-full items-center gap-1 rounded-full border border-border bg-background py-0.5 pr-1 pl-3 text-sm">
      {children}
    </li>
  );
}
