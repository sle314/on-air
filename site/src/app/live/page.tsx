import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ConcertPickers } from "@/live/concert-pickers";
import { LiveBands, LiveBandsAhead } from "@/live/live-bands";
import { liveIndexPageView } from "@/live/live-index-page.helpers";
import { CONCERT_TABLE } from "@/live/live-page.helpers";
import { HIDDEN } from "@/live/live-seo";
import { everyConcert, liveSeriesList } from "@/live/queries";
import { keptToWent } from "@/marks/went";
import { AddressScope } from "@/shared/address-scope";
import { DetailPage } from "@/shared/detail-page";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import type { SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("liveIndex");
  return { title: t("title"), ...HIDDEN };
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
            <Suspense fallback={<ShowTableLoading />}>
              <AddressScope>
                <ShowTable
                  filters={
                    <ConcertPickers
                      searchParams={searchParams}
                      pickers={concerts.pickers}
                      toggle={concerts.toggle}
                    />
                  }
                  searchParams={searchParams}
                  rows={(_range, carried) => everyConcert(concerts.bandOf(carried))}
                  keep={keptToWent}
                  carry={concerts.carry}
                  spec={CONCERT_TABLE}
                  sortLabels={concerts.sortLabels}
                  base={concerts.base}
                  toRow={concerts.toRow}
                  emptyText={concerts.emptyText}
                  narrow={concerts.narrow}
                />
              </AddressScope>
            </Suspense>
          </section>
        </>
      )}
    </DetailPage>
  );
}
