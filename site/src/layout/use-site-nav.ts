import { usePathname } from "next/navigation";
import { type NavKey, siteNavLinks } from "@/layout/site-nav.helpers";

export function useSiteNav(labels: Record<NavKey, string>) {
  const pathname = usePathname();
  return { links: siteNavLinks(pathname, labels) };
}
