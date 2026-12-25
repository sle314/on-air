import { decoded, LIVE_PATH, SHOWS_PATH } from "@/shared/urls";
import { statsHref } from "@/stats/stats-query";

const LINKS = [
  { href: "/", key: "home", currentUnder: [] },
  { href: SHOWS_PATH, key: "shows", currentUnder: [SHOWS_PATH] },
  { href: "/stats", key: "stats", currentUnder: ["/stats"] },
  { href: LIVE_PATH, key: "live", currentUnder: [LIVE_PATH] },
  { href: "/incomplete", key: "incomplete", currentUnder: ["/incomplete"] },
] as const;

const SHOW_PAGE = /^\/shows\/([^/]+)/;

const isUnder = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

export type NavKey = (typeof LINKS)[number]["key"];

export function siteNavLinks(pathname: string, labels: Record<NavKey, string>) {
  const show = SHOW_PAGE.exec(pathname)?.[1];
  return LINKS.map(({ href, key, currentUnder }) => ({
    key,
    label: labels[key],
    // From a show's pages, stats open for that show.
    href: href === "/stats" && show ? statsHref({ show: decoded(show) }) : href,
    current: pathname === href || currentUnder.some((path) => isUnder(pathname, path)),
  }));
}
