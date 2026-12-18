"use client";

import { TabLinks } from "@/shared/tab-links";
import type { ShowTab } from "@/show/show-tabs.helpers";
import { useShowTabs } from "@/show/use-show-tabs";

/** A show's sections, marking the one open. */
export function ShowTabs({ label, tabs }: { label: string; tabs: ShowTab[] }) {
  const { links } = useShowTabs(tabs);
  return <TabLinks label={label} tabs={links} />;
}
