"use client";

import { useMyConcertsTabs } from "@/marks/use-my-concerts-tabs";
import { type TabLink, TabLinks } from "@/shared/tab-links";

/** My concerts' List and Highlights tabs, keeping the band the address picked. */
export function MyConcertsTabs({ label, tabs }: { label: string; tabs: TabLink[] }) {
  const { links } = useMyConcertsTabs(tabs);
  return <TabLinks label={label} tabs={links} />;
}
