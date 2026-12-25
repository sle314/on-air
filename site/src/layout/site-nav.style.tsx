import { ChartColumn, CircleAlert, Guitar, House, Radio } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { NavKey } from "@/layout/site-nav.helpers";
import { cn } from "@/shared/utils";

const ICONS = {
  home: House,
  shows: Radio,
  stats: ChartColumn,
  live: Guitar,
  incomplete: CircleAlert,
} satisfies Record<NavKey, unknown>;

export function NavList({ children }: { children: ReactNode }) {
  return <ul className="flex items-center gap-1">{children}</ul>;
}

export function NavLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link
      {...props}
      className={cn(
        "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
        "aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground",
      )}
    />
  );
}

export function NavLinkIcon({ page }: { page: NavKey }) {
  const Icon = ICONS[page];
  return <Icon aria-hidden="true" className="size-4" />;
}

export function NavLinkText({ children }: { children: ReactNode }) {
  return <span className="sr-only sm:not-sr-only">{children}</span>;
}
