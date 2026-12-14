import Link from "next/link";
import type { ReactNode } from "react";

export interface RankedItem {
  key: string | number;
  href: string;
  title: string;
  detail?: ReactNode;
  count: string;
}

export function RankedList({ items }: { items: RankedItem[] }) {
  return (
    <ol className="divide-y">
      {items.map((item, index) => (
        <li key={item.key} className="flex items-baseline gap-3 py-2">
          <span className="w-6 shrink-0 text-right text-sm tabular-nums text-muted-foreground">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <Link href={item.href} className="font-medium hover:underline">
              {item.title}
            </Link>
            {item.detail && (
              <div className="truncate text-sm text-muted-foreground">{item.detail}</div>
            )}
          </div>
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{item.count}</span>
        </li>
      ))}
    </ol>
  );
}
