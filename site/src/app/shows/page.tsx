import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/artwork/artwork";
import { FavoritesLoadError } from "@/favorites/favorites-load-error";
import { RowFavorite } from "@/favorites/row-favorite";
import { pageMetadata } from "@/seo/metadata";
import { ListNote, ListPage, ListPageHeader } from "@/shared/list-page";
import { SHOWS_PATH } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { RadioTabs } from "@/show/radio-tabs";
import { showsPageView } from "@/show/shows-page.helpers";
import {
  ShowCard,
  ShowCardGrid,
  ShowCardLink,
  ShowCardName,
  ShowCardProgress,
  ShowCardStar,
} from "@/show/shows-page.style";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shows");
  return pageMetadata({ title: t("title"), description: t("intro"), path: SHOWS_PATH });
}

export default async function ShowsPage() {
  const t = await getTranslations();
  const shows = await listShows();
  const view = showsPageView(shows, t);
  return (
    <ListPage>
      <ListPageHeader title={t("shows.title")} intro={t("shows.intro")} />
      <RadioTabs open="shows" />
      {view.empty ? (
        <ListNote>{t("shows.empty")}</ListNote>
      ) : (
        <>
          <FavoritesLoadError />
          <ShowCardGrid>
            {view.cards.map((card) => (
              <ShowCard key={card.id}>
                <ShowCardLink href={card.href}>
                  <Artwork
                    src={card.imageUrl}
                    alt=""
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                    placement="gridTile"
                  />
                  <ShowCardName>{card.name}</ShowCardName>
                  <ShowCardProgress>{card.progress}</ShowCardProgress>
                </ShowCardLink>
                <ShowCardStar>
                  <RowFavorite favorite={card.favorite} />
                </ShowCardStar>
              </ShowCard>
            ))}
          </ShowCardGrid>
        </>
      )}
    </ListPage>
  );
}
