import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { DrillList } from "@/drill/drill-list";
import { AddressPicker } from "@/live/address-picker";
import { liveIndexPageView } from "@/live/live-index-page.helpers";
import { CONCERT_TABLE } from "@/live/live-page.helpers";
import { HIDDEN } from "@/live/live-seo";
import { everyConcert, liveSeriesList } from "@/live/queries";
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
            <DrillList numbered={false} rows={view.bandRows} />
          </section>
          <section>
            <SectionHeading>{t("liveIndex.concerts")}</SectionHeading>
            {view.bandPicker && (
              <Suspense fallback={null}>
                <AddressPicker
                  param={view.bandPicker.param}
                  label={view.bandPicker.label}
                  allText={view.bandPicker.allText}
                  options={view.bandPicker.options}
                />
              </Suspense>
            )}
            <Suspense fallback={<ShowTableLoading />}>
              <ShowTable
                searchParams={searchParams}
                rows={(_range, carried) => everyConcert(concerts.bandOf(carried))}
                carry={concerts.carry}
                spec={CONCERT_TABLE}
                sortLabels={concerts.sortLabels}
                base={concerts.base}
                toRow={concerts.toRow}
                emptyText={concerts.emptyText}
                narrow={concerts.narrow}
              />
            </Suspense>
          </section>
        </>
      )}
    </DetailPage>
  );
}
