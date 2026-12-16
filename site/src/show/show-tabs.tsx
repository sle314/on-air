"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { TabLinks } from "@/shared/tab-links";

export interface ShowTab {
  /** The tab's route segment under the show; null for the overview. */
  segment: string | null;
  href: string;
  text: string;
}

/** A show's sections, marking the one open. */
export function ShowTabs({ label, tabs }: { label: string; tabs: ShowTab[] }) {
  const open = useSelectedLayoutSegment();
  return (
    <TabLinks
      label={label}
      tabs={tabs.map(({ href, text, segment }) => ({ href, text, current: segment === open }))}
    />
  );
}
