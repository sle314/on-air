import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ArtistHeader } from "@/artist/artist-header";
import { artistHubOf } from "@/artist/artist-hub";
import { artistPageView } from "@/artist/artist-page.helpers";
import { artistMetadata } from "@/artist/artist-seo";
import { artistSongs } from "@/artist/queries";
import { DrillList } from "@/drill/drill-list";
import { ConcertPickers } from "@/live/concert-pickers";
import { CONCERT_TABLE } from "@/live/live-page.helpers";
import { HIDDEN, liveMetadata } from "@/live/live-seo";
import { bandCities, bandTours, concertList, liveCoversOf } from "@/live/queries";
import { keptToWent } from "@/marks/went";
import { artistParams } from "@/routes/params";
import { JsonLd } from "@/seo/json-ld";
import { AddressScope } from "@/shared/address-scope";
import { DetailPage } from "@/shared/detail-page";
import { SectionHeading } from "@/shared/section-heading";
import type { SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = artistParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const hub = await artistHubOf(params);
  if (!hub) return { title: t("notFound.title") };
  if (!hub.radio) return hub.live ? liveMetadata(hub.live) : { title: t("notFound.title") };
  const metadata = await artistMetadata(hub.radio, await artistSongs(hub.radio.id));
  // A page that lists concerts is kept from search engines, as every live page is.
  return hub.live ? { ...metadata, ...HIDDEN } : metadata;
}

/** A band's concerts when they are loaded, else the songs the radio played. */
export default async function ArtistPage({ params, searchParams }: Props) {
  const hub = await artistHubOf(params);
  if (!hub) notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const [songs, tours, cities, covers] = await Promise.all([
    hub.radio ? artistSongs(hub.radio.id) : [],
    hub.live ? bandTours(hub.live.id) : [],
    hub.live ? bandCities(hub.live.id) : [],
    hub.radio ? liveCoversOf(hub.radio.id) : [],
  ]);
  const view = artistPageView({ hub, songs, tours, cities, covers, t, tc });
  const concerts = view.concerts;
  return (
    <DetailPage>
      {view.jsonLd && <JsonLd data={view.jsonLd} />}
      <ArtistHeader hub={hub} tab={view.tab} />
      {concerts ? (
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
              rows={(_range, carried) => concertList(concerts.id, concerts.tourOf(carried))}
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
      ) : (
        <section>
          <SectionHeading>{t("artist.songs")}</SectionHeading>
          <DrillList above={["artist"]} rows={view.songRows} />
        </section>
      )}
      {view.coveredLive && (
        <section>
          <SectionHeading>{t("live.coveredLive")}</SectionHeading>
          <DrillList numbered={false} rows={view.coveredLive} />
        </section>
      )}
    </DetailPage>
  );
}
