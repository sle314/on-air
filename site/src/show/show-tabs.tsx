"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "@/shared/utils";

export interface ShowTab {
  /** The tab's route segment under the show; null for the overview. */
  segment: string | null;
  href: string;
  text: string;
}

/** A show's sections, marking the one open. */
export function ShowTabs({ label, tabs }: { label: string; tabs: ShowTab[] }) {
  const open = useSelectedLayoutSegment();
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => {
        const current = tab.segment === open;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
              current
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.text}
          </Link>
        );
      })}
    </nav>
  );
}
