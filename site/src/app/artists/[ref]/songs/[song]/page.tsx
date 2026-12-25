import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { creditedArtistSlugs } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { FavoriteStar } from "@/favorites/favorite-star";
import { bandSongPageView } from "@/live/band-song-page.helpers";
import { RadioLink, SongBandLink, SongLine, WriterLink } from "@/live/band-song-page.style";
import { CONCERT_TABLE } from "@/live/live-page.helpers";
import { bandSongMetadata } from "@/live/live-seo";
import { bandSong, concertsPlaying, liveSeriesOf } from "@/live/queries";
import { bandSongParams } from "@/routes/params";
import { DetailHeader, DetailPage } from "@/shared/detail-page";
import { SectionHeading } from "@/shared/section-heading";
import { decoded, type SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { airedSongSlugs } from "@/song/queries";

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
  const [t, tc, songs, artists] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    airedSongSlugs(),
    creditedArtistSlugs(),
  ]);
  const view = bandSongPageView({ ...found, pages: { songs, artists }, t, tc });
  return (
    <DetailPage>
      <DetailHeader
        picture={<Artwork src={view.image} alt="" sizes="160px" placement="pageHeader" />}
        above={<SongBandLink href={view.band.href}>{view.band.name}</SongBandLink>}
        title={view.title}
        action={view.favorite && <FavoriteStar favorite={view.favorite} name={view.favoriteName} />}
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
        {view.radioHref && <RadioLink href={view.radioHref}>{t("bandSong.onRadio")}</RadioLink>}
      </DetailHeader>
      <section>
        <SectionHeading>{t("bandSong.concerts")}</SectionHeading>
        <Suspense fallback={<ShowTableLoading />}>
          <ShowTable
            searchParams={searchParams}
            rows={() => concertsPlaying(found.song.trackId, view.scope)}
            spec={CONCERT_TABLE}
            sortLabels={view.sortLabels}
            base={view.base}
            toRow={view.toRow}
            emptyText={view.emptyText}
            narrow={view.narrow}
          />
        </Suspense>
      </section>
    </DetailPage>
  );
}
