import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { MINE_HEADING } from "@/account/mine.helpers";
import { signInSettings } from "@/account/sign-in-settings";
import { HIDDEN } from "@/live/live-seo";
import { DetailPage } from "@/shared/detail-page";
import { ListPageHeader } from "@/shared/list-page";

export const metadata: Metadata = HIDDEN;

/** The signed-in visitor's own pages; only their shell is prerendered. */
export default async function MineLayout({ children }: { children: ReactNode }) {
  if (!signInSettings()) notFound();
  const t = await getTranslations("mine");
  return (
    <DetailPage>
      <ListPageHeader id={MINE_HEADING} title={t("title")} intro={t("intro")} />
      {children}
    </DetailPage>
  );
}
