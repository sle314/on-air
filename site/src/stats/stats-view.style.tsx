import Link from "next/link";
import type { ReactNode } from "react";
import { Input } from "@/shared/ui/input";

export function StatsPageStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function ShowPromptStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function StatsBody({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function FilterPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2.5 rounded-xl border border-border bg-muted/50 px-3 py-2.5 dark:bg-card">
      {children}
    </div>
  );
}

export function DateField({
  id,
  name,
  defaultValue,
}: {
  id: string;
  name: string;
  defaultValue: string;
}) {
  return <Input id={id} type="date" name={name} defaultValue={defaultValue} className="w-36" />;
}

export function ReleasedYears({ children }: { children: ReactNode }) {
  return <span className="flex gap-1.5">{children}</span>;
}

export function StatsResults({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function ResultsHead({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function CountedLine({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function ClearEpisodesLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="underline hover:text-foreground">
      {children}
    </Link>
  );
}
