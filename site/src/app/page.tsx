import { getTranslations } from "next-intl/server";
import { Artwork } from "@/artwork/artwork";
import { FavoritesLoadError } from "@/favorites/favorites-load-error";
import { RowFavorite } from "@/favorites/row-favorite";
import { ListNote, ListPage, ListPageTitle } from "@/shared/list-page";
import { homePageView } from "@/show/home-page.helpers";
import {
  ShowCard,
  ShowCardGrid,
  ShowCardLink,
  ShowCardName,
  ShowCardProgress,
  ShowCardStar,
} from "@/show/home-page.style";
import { listShows } from "@/show/queries";

export default async function Home() {
  const t = await getTranslations();
  const shows = await listShows();
  const view = homePageView(shows, t);
  return (
    <ListPage>
      <ListPageTitle>{t("home.title")}</ListPageTitle>
      {view.empty ? (
        <ListNote>{t("home.empty")}</ListNote>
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
