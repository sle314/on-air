import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { incompletePageView } from "@/episode/incomplete-page.helpers";
import { incompleteEpisodes } from "@/episode/queries";
import { ListNote, ListPage, ListPageHeader } from "@/shared/list-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("incomplete");
  return { title: t("title") };
}

export default async function IncompletePage() {
  const t = await getTranslations();
  const episodes = await incompleteEpisodes();
  const view = incompletePageView(episodes, t);
  return (
    <ListPage>
      <ListPageHeader title={t("incomplete.title")} intro={t("incomplete.intro")} />
      {view.empty ? (
        <ListNote>{t("incomplete.empty")}</ListNote>
      ) : (
        <DrillList numbered={false} rows={view.rows} />
      )}
    </ListPage>
  );
}
