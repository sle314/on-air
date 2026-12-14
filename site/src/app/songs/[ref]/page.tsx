import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Fragment } from "react";
import { Artwork } from "@/components/artwork";
import { RankedList } from "@/components/ranked-list";
import { SectionHeading } from "@/components/section-heading";
import { songParams } from "@/db/queries/routes";
import { getSong, songAirings, songArtists, songVersions } from "@/db/queries/songs";
import { airDate, approximateTime } from "@/i18n/format";
import { canonical } from "@/lib/canonical";
import { fromRef } from "@/lib/ref";
import { artistPath, episodePath, showPath, songPath } from "@/lib/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = songParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const song = await fromRef(params, getSong);
  if (!song) return { title: t("notFound.title") };
  return {
    title: `${song.title} – ${song.artist}`,
    alternates: canonical(songPath(song.trackId, song.songKey)),
  };
}

export default async function SongPage({ params }: Props) {
  const song = await fromRef(params, getSong);
  if (!song) notFound();
  const t = await getTranslations();
  const [artists, airings, versions] = await Promise.all([
    songArtists(song.recording),
    songAirings(song.recording),
    songVersions(song.recording),
  ]);
  const allVersions = versions.reduce((sum, version) => sum + version.airings, airings.length);
  const episodes = new Set(airings.map((airing) => airing.episodeId)).size;
  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <Artwork src={song.coverUrl} alt="" sizes="160px" className="w-40 shrink-0" />
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{song.title}</h1>
          <p className="text-lg">
            {artists.length === 0
              ? song.artist
              : artists.map((artist, index) => (
                  <Fragment key={artist.id}>
                    {index > 0 && ", "}
                    <Link href={artistPath(artist.id, artist.nameKey)} className="hover:underline">
                      {artist.name}
                    </Link>
                  </Fragment>
                ))}
          </p>
          <p className="text-sm text-muted-foreground">
            {song.album && `${t("song.album", { album: song.album })} · `}
            {t("units.plays", { count: airings.length })} ·{" "}
            {t("units.episodes", { count: episodes })}
            {versions.length > 0 && ` · ${t("song.allVersions", { count: allVersions })}`}
          </p>
        </div>
      </header>

      <section>
        <SectionHeading>{t("song.airings")}</SectionHeading>
        <ol className="divide-y">
          {airings.map((airing) => (
            <li
              key={`${airing.episodeId}-${airing.startS}`}
              className="flex flex-wrap items-baseline gap-x-3 py-2"
            >
              <Link
                href={episodePath(airing.episodeId, airing.airDate)}
                className="font-medium hover:underline"
              >
                {airDate(airing.airDate)}
              </Link>
              <span className="text-sm text-muted-foreground">
                {airing.showSlug && airing.showName ? (
                  <Link href={showPath(airing.showSlug)} className="hover:underline">
                    {airing.showName}
                  </Link>
                ) : (
                  t("song.guestMix")
                )}
                {" · "}
                {t("song.at", { time: approximateTime(airing.startS) })}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {versions.length > 0 && (
        <section>
          <SectionHeading>{t("song.otherVersions")}</SectionHeading>
          <RankedList
            items={versions.map((version) => ({
              key: String(version.trackId),
              href: songPath(version.trackId, version.songKey),
              title: version.title,
              detail: version.artist,
              count: t("units.plays", { count: version.airings }),
            }))}
          />
        </section>
      )}
    </div>
  );
}
