import Link from "next/link";

export function EntryLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:underline">
      {children}
    </Link>
  );
}

export function EntryDetail({ children }: { children: string }) {
  return <span className="text-muted-foreground"> · {children}</span>;
}
