import Link from "next/link";
import type { ReactNode } from "react";

export function MyConcertsBox({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function NameLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:underline">
      {children}
    </Link>
  );
}
