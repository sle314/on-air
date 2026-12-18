import Link from "next/link";
import type { ReactNode } from "react";

export function SongArtists({ children }: { children: ReactNode }) {
  return <p className="text-lg">{children}</p>;
}

export function SongArtistLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:underline">
      {children}
    </Link>
  );
}
