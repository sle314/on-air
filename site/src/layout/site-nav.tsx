"use client";

import type { NavKey } from "@/layout/site-nav.helpers";
import { NavLink, NavLinkIcon, NavLinkText, NavList } from "@/layout/site-nav.style";
import { useSiteNav } from "@/layout/use-site-nav";

/** The site's main pages. On narrow screens only the icons show; their names stay readable
 * to screen readers. */
export function SiteNav({ label, labels }: { label: string; labels: Record<NavKey, string> }) {
  const { links } = useSiteNav(labels);
  return (
    <nav aria-label={label}>
      <NavList>
        {links.map((link) => (
          <li key={link.key}>
            <NavLink
              href={link.href}
              aria-current={link.current ? "page" : undefined}
              title={link.label}
            >
              <NavLinkIcon page={link.key} />
              <NavLinkText>{link.label}</NavLinkText>
            </NavLink>
          </li>
        ))}
      </NavList>
    </nav>
  );
}
