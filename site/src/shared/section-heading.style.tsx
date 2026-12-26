import Link from "next/link";
import type { ReactNode } from "react";

export function SectionHeadingRow({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex items-baseline justify-between gap-4">{children}</div>;
}

export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2
      id={id}
      tabIndex={id ? -1 : undefined}
      className="font-heading text-lg font-semibold tracking-tight rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </h2>
  );
}

export function SectionAllLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm hover:underline">
      {children}
    </Link>
  );
}
