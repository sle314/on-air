import { EPISODES_PATH, LIVE_PATH, SHOWS_PATH } from "@/shared/urls";
import { STATS_PATHS } from "@/stats/stats-query";

const LINKS = [
  { href: "/", key: "home", currentUnder: [] },
  {
    href: SHOWS_PATH,
    key: "shows",
    currentUnder: [SHOWS_PATH, STATS_PATHS.highlights, EPISODES_PATH],
  },
  { href: LIVE_PATH, key: "live", currentUnder: [LIVE_PATH] },
  { href: "/incomplete", key: "incomplete", currentUnder: ["/incomplete"] },
] as const;

const isUnder = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

export type NavKey = (typeof LINKS)[number]["key"];

export function siteNavLinks(pathname: string, labels: Record<NavKey, string>) {
  return LINKS.map(({ href, key, currentUnder }) => ({
    key,
    label: labels[key],
    href,
    current: pathname === href || currentUnder.some((path) => isUnder(pathname, path)),
  }));
}
