import { getTranslations } from "next-intl/server";
import { type ArtistTab, artistHeaderView } from "@/artist/artist-header.helpers";
import { ArtistCountries } from "@/artist/artist-header.style";
import type { ArtistHub } from "@/artist/artist-hub";
import { ArtistPhoto } from "@/artist/artist-photo";
import { Artwork } from "@/artwork/artwork";
import { FavoriteStar } from "@/favorites/favorite-star";
import { DetailFacts, DetailHeader, DetailHighlightsLink } from "@/shared/detail-page";
import { TabLinks } from "@/shared/tab-links";

/** The header of every page of an artist, with the tabs between them when there are some. */
export async function ArtistHeader({ hub, tab }: { hub: ArtistHub; tab: ArtistTab | null }) {
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const view = artistHeaderView(hub, tab, t, tc);
  return (
    <>
      <DetailHeader
        picture={
          <>
            {view.songCover && (
              <Artwork src={view.songCover} alt={view.name} sizes="160px" placement="pageHeader" />
            )}
            {view.photo && <ArtistPhoto photo={view.photo} name={view.name} />}
          </>
        }
        title={view.name}
        action={<FavoriteStar favorite={view.favorite} />}
      >
        {view.countries && <ArtistCountries>{view.countries}</ArtistCountries>}
        {view.radioFacts && <DetailFacts>{view.radioFacts}</DetailFacts>}
        {view.liveFacts && <DetailFacts>{view.liveFacts}</DetailFacts>}
        {view.highlightsHref && (
          <DetailHighlightsLink href={view.highlightsHref}>
            {t("stats.seeRadioHighlights")}
          </DetailHighlightsLink>
        )}
      </DetailHeader>
      {view.tabs && <TabLinks label={t("artist.tabs.label")} tabs={view.tabs} />}
    </>
  );
}
