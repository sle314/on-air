import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MyConcertsLoading } from "@/marks/my-concerts-loading";
import { MyConcertsSection } from "@/marks/my-concerts-section";
import { MyConcertsTabs } from "@/marks/my-concerts-tabs";
import { myConcertsTabs } from "@/marks/my-concerts-tabs.helpers";
import { ListIntro } from "@/shared/list-page";
import { TabLinks } from "@/shared/tab-links";
import type { SearchParams } from "@/shared/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myConcerts");
  return { title: t("highlightsTitle") };
}

/** The highlights of the concerts the signed-in visitor marked, one band at a time. */
export default async function MyConcertHighlightsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const t = await getTranslations();
  const tabs = myConcertsTabs("highlights", t);
  return (
    <>
      <ListIntro>{t("myConcerts.intro")}</ListIntro>
      <Suspense fallback={<TabLinks label={tabs.label} tabs={tabs.tabs} />}>
        <MyConcertsTabs label={tabs.label} tabs={tabs.tabs} />
      </Suspense>
      <Suspense fallback={<MyConcertsLoading />}>
        <MyConcertsSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}
