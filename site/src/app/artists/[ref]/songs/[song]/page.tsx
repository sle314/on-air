import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { artistsWithPage } from "@/artist/queries";
import { FavoriteStar } from "@/favorites/favorite-star";
import { AddressScope } from "@/live/address-scope";
import { bandSongPageView } from "@/live/band-song-page.helpers";
import { SongBandLink, SongLine, SongPageLink, WriterLink } from "@/live/band-song-page.style";
import { ConcertPickers } from "@/live/concert-pickers";
import { CONCERT_TABLE } from "@/live/live-page.helpers";
import { bandSongMetadata } from "@/live/live-seo";
import { bandSong, concertsPlaying, liveSeriesOf } from "@/live/queries";
import { keptToWent } from "@/marks/went";
import { bandSongParams } from "@/routes/params";
import { DetailHeader, DetailPage } from "@/shared/detail-page";
import { SectionHeading } from "@/shared/section-heading";
import { decoded, type SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { SongPicture } from "@/song/song-picture";

interface Props {
  params: Promise<{ ref: string; song: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = bandSongParams;

async function bandSongOf(params: Props["params"]) {
  const { ref, song } = await params;
  const band = await liveSeriesOf(decoded(ref));
  const found = band && (await bandSong(band.id, decoded(song)));
  return band && found ? { band, song: found } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const found = await bandSongOf(params);
  if (!found) return { title: t("notFound.title") };
  return bandSongMetadata(found.band, found.song);
}

/** A song as one band played it live. */
export default async function BandSongPage({ params, searchParams }: Props) {
  const found = await bandSongOf(params);
  if (!found) notFound();
  const [t, tc, artists] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    artistsWithPage(),
  ]);
  const view = bandSongPageView({ ...found, pages: { artists }, t, tc });
  return (
    <DetailPage>
      <DetailHeader
        picture={<SongPicture cover={view.image} photo={view.photo} />}
        above={<SongBandLink href={view.band.href}>{view.band.name}</SongBandLink>}
        title={view.title}
        action={<FavoriteStar favorite={view.favorite} />}
      >
        {view.writtenBy && (
          <SongLine>
            <span>{view.writtenBy}</span>
            {view.writers.map((writer) => (
              <WriterLink key={writer.href} href={writer.href}>
                {writer.name}
              </WriterLink>
            ))}
            {view.writerName && <span>{view.writerName}</span>}
          </SongLine>
        )}
        <SongLine>{view.facts}</SongLine>
        {view.roles && <SongLine>{view.roles}</SongLine>}
        <SongPageLink href={view.songHref}>{t("bandSong.songPage")}</SongPageLink>
      </DetailHeader>
      <section>
        <SectionHeading>{t("bandSong.concerts")}</SectionHeading>
        <Suspense fallback={<ShowTableLoading />}>
          <AddressScope>
            <ShowTable
              searchParams={searchParams}
              filters={<ConcertPickers />}
              rows={(_range, carried) =>
                keptToWent(concertsPlaying(found.song.trackId, view.scope), carried)
              }
              carry={view.carry}
              spec={CONCERT_TABLE}
              sortLabels={view.sortLabels}
              base={view.base}
              toRow={view.toRow}
              emptyText={view.emptyText}
              narrow={view.narrow}
            />
          </AddressScope>
        </Suspense>
      </section>
    </DetailPage>
  );
}
