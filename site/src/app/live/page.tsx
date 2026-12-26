import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ConcertTable } from "@/live/concert-table";
import { LiveBands, LiveBandsAhead } from "@/live/live-bands";
import { liveIndexPageView } from "@/live/live-index-page.helpers";
import { HIDDEN } from "@/live/live-seo";
import { everyConcert, liveSeriesList } from "@/live/queries";
import { pageMetadata } from "@/seo/metadata";
import { DetailPage } from "@/shared/detail-page";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { LIVE_PATH, type SearchParams } from "@/shared/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("liveIndex");
  const metadata = await pageMetadata({
    title: t("title"),
    description: t("intro"),
    path: LIVE_PATH,
  });
  return { ...metadata, ...HIDDEN };
}

interface Props {
  searchParams: Promise<SearchParams>;
}

/** Every band whose concerts are loaded, and every concert of them all. */
export default async function LivePage({ searchParams }: Props) {
  const [t, tc, bands] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    liveSeriesList(),
  ]);
  const view = liveIndexPageView({ bands, t, tc });
  const concerts = view.concerts;
  return (
    <DetailPage>
      <ListPageHeader title={t("liveIndex.title")} intro={t("liveIndex.intro")} />
      {view.empty ? (
        <ListNote>{view.emptyText}</ListNote>
      ) : (
        <>
          <section>
            <SectionHeading>{t("liveIndex.bands")}</SectionHeading>
            <Suspense fallback={<LiveBandsAhead bands={bands} />}>
              <LiveBands bands={bands} searchParams={searchParams} />
            </Suspense>
          </section>
          <section>
            <SectionHeading>{t("liveIndex.concerts")}</SectionHeading>
            <ConcertTable
              searchParams={searchParams}
              rows={(carried) => everyConcert(concerts.bandOf(carried))}
              view={concerts}
            />
          </section>
        </>
      )}
    </DetailPage>
  );
}
