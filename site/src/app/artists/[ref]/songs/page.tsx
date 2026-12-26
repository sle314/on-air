import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ArtistHeader } from "@/artist/artist-header";
import { artistHubOf } from "@/artist/artist-hub";
import { artistsWithPage } from "@/artist/queries";
import { AddressPickers } from "@/live/address-picker";
import { HIDDEN } from "@/live/live-seo";
import { liveSongsPageView } from "@/live/live-songs-page.helpers";
import { bandAlbums, bandTours } from "@/live/queries";
import { liveParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { AddressScope } from "@/shared/address-scope";
import { DetailPage } from "@/shared/detail-page";
import { artistSongsPath, type SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { SONG_TABLE } from "@/show/table-specs";
import { songStats } from "@/stats/queries";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = liveParams;

/** Only a band with concerts has this tab. */
async function bandHubOf(params: Props["params"]) {
  const hub = await artistHubOf(params);
  return hub?.live ? { ...hub, live: hub.live } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const hub = await bandHubOf(params);
  if (!hub) return { title: t("notFound.title") };
  const metadata = await pageMetadata({
    title: t("artist.songsTitle", { name: hub.name }),
    description: t("artist.songsTitle", { name: hub.name }),
    path: artistSongsPath(hub.slug),
  });
  return { ...metadata, ...HIDDEN };
}

/** Every song a band played live, as a show's songs table. */
export default async function ArtistSongsPage({ params, searchParams }: Props) {
  const hub = await bandHubOf(params);
  if (!hub) notFound();
  const [t, artists, tours, albums] = await Promise.all([
    getTranslations(),
    artistsWithPage(),
    bandTours(hub.live.id),
    bandAlbums(hub.live.id),
  ]);
  const view = liveSongsPageView(hub.live, { artists }, tours, albums, t);
  return (
    <DetailPage>
      <ArtistHeader hub={hub} tab="songs" />
      <Suspense fallback={<ShowTableLoading />}>
        <AddressScope>
          <ShowTable
            filters={<AddressPickers pickers={view.pickers} />}
            searchParams={searchParams}
            rows={(range, carried) =>
              songStats(view.scope(range, carried)).then(view.keepAlbum(carried))
            }
            carry={view.carry}
            spec={SONG_TABLE}
            sortLabels={view.sortLabels}
            letterLabel={view.letterLabel}
            base={view.base}
            toRow={view.toRow}
            emptyText={view.emptyText}
          />
        </AddressScope>
      </Suspense>
    </DetailPage>
  );
}
