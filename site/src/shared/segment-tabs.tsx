"use client";

import type { SegmentTab } from "@/shared/segment-tabs.helpers";
import { TabLinks } from "@/shared/tab-links";
import { useSegmentTabs } from "@/shared/use-segment-tabs";

/** Tabs for the pages under one layout, marking the one open. */
export function SegmentTabs({ label, tabs }: { label: string; tabs: SegmentTab[] }) {
  const { links } = useSegmentTabs(tabs);
  return <TabLinks label={label} tabs={links} />;
}
