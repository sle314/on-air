import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { artistHeaderView } from "@/artist/artist-header.helpers";
import { ArtistCountries } from "@/artist/artist-header.style";
import { artistHubOf } from "@/artist/artist-hub";
import { ArtistPhoto } from "@/artist/artist-photo";
import { Artwork } from "@/artwork/artwork";
import { FavoriteStar } from "@/favorites/favorite-star";
import { DetailFacts, DetailHeader, DetailHighlightsLink } from "@/shared/detail-page";
import { SegmentTabs } from "@/shared/segment-tabs";

/** The header of every page of an artist, with the tabs between them when there are some. */
export async function ArtistHeader({ params }: { params: Promise<{ ref: string }> }) {
  const hub = await artistHubOf(params);
  if (!hub) notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const view = artistHeaderView(hub, t, tc);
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
      {view.tabs && <SegmentTabs label={t("artist.tabs.label")} tabs={view.tabs} />}
    </>
  );
}
