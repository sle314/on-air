"use client";

import { ChartColumn, CircleAlert, Radio } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { decoded } from "@/shared/urls";
import { cn } from "@/shared/utils";
import { statsHref } from "@/stats/stats-query";

const LINKS = [
  { href: "/", key: "shows", Icon: Radio },
  { href: "/stats", key: "stats", Icon: ChartColumn },
  { href: "/incomplete", key: "incomplete", Icon: CircleAlert },
] as const;

const SHOW_PAGE = /^\/shows\/([^/]+)/;

type NavKey = (typeof LINKS)[number]["key"];

/** The site's main pages. On narrow screens only the icons show; their names stay readable
 * to screen readers. */
export function SiteNav({ label, labels }: { label: string; labels: Record<NavKey, string> }) {
  const pathname = usePathname();
  const current = (href: string) =>
    href === "/" ? pathname === "/" || pathname.startsWith("/shows") : pathname.startsWith(href);
  const show = SHOW_PAGE.exec(pathname)?.[1];
  // From a show's pages, stats open for that show.
  const target = (href: string) =>
    href === "/stats" && show ? statsHref({ show: decoded(show) }) : href;
  return (
    <nav aria-label={label}>
      <ul className="flex items-center gap-1">
        {LINKS.map(({ href, key, Icon }) => (
          <li key={key}>
            <Link
              href={target(href)}
              aria-current={current(href) ? "page" : undefined}
              title={labels[key]}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                "aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              <span className="sr-only sm:not-sr-only">{labels[key]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
