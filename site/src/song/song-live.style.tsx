import Link from "next/link";
import type { ReactNode } from "react";

export function SongLiveSection({ children }: { children: ReactNode }) {
  return <section className="space-y-4">{children}</section>;
}

export function SongLiveFacts({ children }: { children: ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}

export function SongBandLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="font-medium hover:underline">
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
