import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { LATEST_CONCERTS, liveIndexPageView } from "@/live/live-index-page.helpers";
import { HIDDEN } from "@/live/live-seo";
import { latestConcerts, liveSeriesList } from "@/live/queries";
import { DetailPage } from "@/shared/detail-page";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("liveIndex");
  return { title: t("title"), ...HIDDEN };
}

/** Every band whose concerts are loaded, and the latest of their concerts. */
export default async function LivePage() {
  const [t, tc, bands, concerts] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    liveSeriesList(),
    latestConcerts(LATEST_CONCERTS),
  ]);
  const view = liveIndexPageView({ bands, concerts, t, tc });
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
            <SectionHeading>{t("liveIndex.latest")}</SectionHeading>
            <DrillList numbered={false} rows={view.concertRows} />
          </section>
        </>
      )}
    </DetailPage>
  );
}
