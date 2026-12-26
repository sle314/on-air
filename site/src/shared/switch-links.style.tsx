import { ChartColumn, Guitar, Layers, Radio } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

const SWITCH_ICONS = { all: Layers, live: Guitar, radio: Radio, stats: ChartColumn };

export type SwitchIconName = keyof typeof SWITCH_ICONS;

export function SwitchNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1">
      {children}
    </nav>
  );
}

export function SwitchLink({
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

export function SwitchIcon({ icon }: { icon: SwitchIconName }) {
  const Icon = SWITCH_ICONS[icon];
  return <Icon aria-hidden="true" className="size-4" />;
}
