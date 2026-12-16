import Link from "next/link";
import { cn } from "@/shared/utils";

export interface TabLink {
  href: string;
  text: string;
  current: boolean;
}

/** A row of links to a page's views, the open one marked. */
export function TabLinks({ label, tabs }: { label: string; tabs: TabLink[] }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={cn(
            "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
            tab.current
              ? "border-foreground font-medium"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.text}
        </Link>
      ))}
    </nav>
  );
}
