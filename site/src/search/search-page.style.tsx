import { Guitar, Layers, Radio } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function SearchPageStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function ShownNote({ children }: { children: string }) {
  return <p className="mb-2 text-sm text-muted-foreground">{children}</p>;
}

const SOURCE_ICONS = { all: Layers, live: Guitar, radio: Radio };

export function SourceSwitch({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1">
      {children}
    </nav>
  );
}

export function SourceLink({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors sm:min-h-9",
        current
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

export function SourceIcon({ source }: { source: keyof typeof SOURCE_ICONS }) {
  const Icon = SOURCE_ICONS[source];
  return <Icon aria-hidden="true" className="size-4" />;
}

export function SearchGroup({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function SearchGroupTitle({ children }: { children: string }) {
  return <h2 className="border-b pb-2 font-heading text-xl font-semibold">{children}</h2>;
}
