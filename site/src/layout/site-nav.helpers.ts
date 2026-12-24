import { decoded, LIVE_PATH } from "@/shared/urls";
import { statsHref } from "@/stats/stats-query";

const LINKS = [
  { href: "/", key: "shows" },
  { href: "/stats", key: "stats" },
  { href: LIVE_PATH, key: "live" },
  { href: "/incomplete", key: "incomplete" },
] as const;

const SHOW_PAGE = /^\/shows\/([^/]+)/;

export type NavKey = (typeof LINKS)[number]["key"];

export function siteNavLinks(pathname: string, labels: Record<NavKey, string>) {
  const show = SHOW_PAGE.exec(pathname)?.[1];
  return LINKS.map(({ href, key }) => ({
    key,
    label: labels[key],
    // From a show's pages, stats open for that show.
    href: href === "/stats" && show ? statsHref({ show: decoded(show) }) : href,
    current:
      href === "/" ? pathname === "/" || pathname.startsWith("/shows") : pathname.startsWith(href),
  }));
}
