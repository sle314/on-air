import Link from "next/link";
import type { ReactNode } from "react";

export function SongBandLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm text-muted-foreground hover:underline">
      {children}
    </Link>
  );
}

export function SongLine({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function WriterLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="font-medium text-foreground hover:underline">
      {children}
    </Link>
  );
}

export function SongPageLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}
