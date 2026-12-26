import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { MINE_HEADING } from "@/account/mine.helpers";
import { mineLayoutView } from "@/account/mine-page.helpers";
import { MinePageBody } from "@/account/mine-page.style";
import { signInSettings } from "@/account/sign-in-settings";
import { DetailPage } from "@/shared/detail-page";
import { ListPageHeader } from "@/shared/list-page";
import { SegmentTabs } from "@/shared/segment-tabs";

// A visitor's own pages are for them alone.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The signed-in visitor's own pages; only their shell is prerendered. */
export default async function MineLayout({ children }: { children: ReactNode }) {
  if (!signInSettings()) notFound();
  const view = mineLayoutView(await getTranslations());
  return (
    <DetailPage>
      <ListPageHeader id={MINE_HEADING} title={view.title} intro={view.intro} />
      <SegmentTabs label={view.tabsLabel} tabs={view.tabs} />
      <MinePageBody>{children}</MinePageBody>
    </DetailPage>
  );
}
