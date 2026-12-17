import { TabRow, TabRowLink } from "@/shared/tab-links.style";

export interface TabLink {
  href: string;
  text: string;
  current: boolean;
}

/** A row of links to a page's views, the open one marked. */
export function TabLinks({ label, tabs }: { label: string; tabs: TabLink[] }) {
  return (
    <TabRow label={label}>
      {tabs.map((tab) => (
        <TabRowLink
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          current={tab.current}
        >
          {tab.text}
        </TabRowLink>
      ))}
    </TabRow>
  );
}
