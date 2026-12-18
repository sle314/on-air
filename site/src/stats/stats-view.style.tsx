import Link from "next/link";
import type { ReactNode } from "react";
import { Input } from "@/shared/ui/input";

export function StatsPageStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function StatsHeadingBox({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function StatsTitle({ children }: { children: string }) {
  return <h1 className="font-heading text-2xl font-semibold tracking-tight">{children}</h1>;
}

export function StatsIntro({ children }: { children: string }) {
  return <p className="max-w-prose text-muted-foreground">{children}</p>;
}

export function ShowPromptStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function StatsNote({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function StatsBody({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function FilterRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>;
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
  return <div className="space-y-8">{children}</div>;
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

export function PlayedLists({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-10 md:grid-cols-2">{children}</div>;
}
