import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MyConcertsList } from "@/marks/my-concerts-list";
import { MyConcertsLoading } from "@/marks/my-concerts-loading";
import { MyConcertsTabs } from "@/marks/my-concerts-tabs";
import { myConcertsTabs } from "@/marks/my-concerts-tabs.helpers";
import { ListIntro } from "@/shared/list-page";
import { TabLinks } from "@/shared/tab-links";
import type { SearchParams } from "@/shared/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myConcerts");
  return { title: t("title") };
}

/** Every concert the signed-in visitor marked. */
export default async function MyConcertsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const t = await getTranslations();
  const tabs = myConcertsTabs("list", t);
  return (
    <>
      <ListIntro>{t("myConcerts.intro")}</ListIntro>
      <Suspense fallback={<TabLinks label={tabs.label} tabs={tabs.tabs} />}>
        <MyConcertsTabs label={tabs.label} tabs={tabs.tabs} />
      </Suspense>
      <Suspense fallback={<MyConcertsLoading />}>
        <MyConcertsList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
