import { ChartColumn, Guitar, Radio } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

type Entry = "live" | "radio" | "stats";

/** Each part of the site in its own colour, strong enough to read in every theme. */
const TONES = {
  live: "bg-pink-500/10 ring-pink-500/40 hover:bg-pink-500/20 [&_svg]:text-pink-600 dark:[&_svg]:text-pink-300",
  radio:
    "bg-sky-500/10 ring-sky-500/40 hover:bg-sky-500/20 [&_svg]:text-sky-600 dark:[&_svg]:text-sky-300",
  stats:
    "bg-amber-500/10 ring-amber-500/40 hover:bg-amber-500/20 [&_svg]:text-amber-600 dark:[&_svg]:text-amber-300",
} satisfies Record<Entry, string>;

const ICONS = { live: Guitar, radio: Radio, stats: ChartColumn } satisfies Record<Entry, unknown>;

export function EntryGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{children}</div>;
}

export function EntryLink({
  href,
  entry,
  children,
}: {
  href: string;
  entry: Entry;
  children: ReactNode;
}) {
  const Icon = ICONS[entry];
  return (
    <Link
      href={href}
      className={cn("flex items-start gap-3 rounded-xl p-4 ring-1 transition-colors", TONES[entry])}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span className="space-y-1">{children}</span>
    </Link>
  );
}

export function EntryTitle({ children }: { children: string }) {
  return <span className="block font-medium">{children}</span>;
}

// Darker than muted text, which falls short of readable contrast on the tinted tiles.
export function EntryText({ children }: { children: string }) {
  return <span className="block text-sm text-foreground/70">{children}</span>;
}

export function Totals({ label, children }: { label: string; children: ReactNode }) {
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-card p-4 ring-1 ring-border sm:grid-cols-3 lg:grid-cols-6"
    >
      {children}
    </dl>
  );
}

export function Total({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-heading text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** A plain box, not a section: each part of the page is a section of its own. */
export function HomeStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function HomeSection({ children }: { children: ReactNode }) {
  return <section className="space-y-3">{children}</section>;
}

export function SectionLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm hover:underline">
      {children}
    </Link>
  );
}
