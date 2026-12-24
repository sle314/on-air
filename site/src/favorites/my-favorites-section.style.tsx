import Link from "next/link";
import type { ReactNode } from "react";

export function MyFavoritesBox({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function FindLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-foreground underline underline-offset-4">
      {children}
    </Link>
  );
}
