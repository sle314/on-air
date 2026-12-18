"use client";

import { ClearAllLink, RemoveFilterLink } from "@/stats/filter-links.style";
import { useFilterLinks } from "@/stats/use-filter-links";

/** A chip's link to the page without its filter. */
export function RemoveFilter({ href, label }: { href: string; label: string }) {
  const { focusList } = useFilterLinks();
  return <RemoveFilterLink href={href} label={label} onClick={focusList} />;
}

/** The link to the page without any filter but the show. */
export function ClearAll({ href, children }: { href: string; children: string }) {
  const { focusList } = useFilterLinks();
  return (
    <ClearAllLink href={href} onClick={focusList}>
      {children}
    </ClearAllLink>
  );
}
