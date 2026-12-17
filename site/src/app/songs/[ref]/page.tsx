import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Fragment } from "react";
import { Artwork } from "@/artwork/artwork";
import { localCountryName } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import { airingRow, artistLinks, songRow } from "@/list/rows";
import { songParams } from "@/routes/params";
import { JsonLd } from "@/seo/json-ld";
import { fromSlug } from "@/shared/ref";
import { SectionHeading } from "@/shared/section-heading";
import {
  getSong,
  type SongEpisode,
  songArtists,
  songBySlug,
  songEpisodes,
  songVersions,
} from "@/song/queries";
import { songJsonLd, songMetadata } from "@/song/song-seo";
import { songLabel } from "@/stats/focus";
import { statsHref } from "@/stats/stats-query";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = songParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const song = await fromSlug(params, songBySlug, getSong);
  if (!song) return { title: t("notFound.title") };
  return songMetadata(song, await songEpisodes(song.recording));
}

export default async function SongPage({ params }: Props) {
  const song = await fromSlug(params, songBySlug, getSong);
  if (!song) notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const [artists, episodes, versions] = await Promise.all([
    songArtists(song.recording),
    songEpisodes(song.recording),
    songVersions(song.recording),
  ]);
  const plays = episodes.reduce((sum, episode) => sum + episode.plays, 0);
  const allVersions = versions.reduce((sum, version) => sum + version.plays, plays);
  const show = mostPlayedShow(episodes);
  const origin = [
    ...song.countries.map((code) => localCountryName(code, tc)),
    ...(song.firstReleased
      ? [t("song.firstReleased", { year: song.firstReleased.slice(0, 4) })]
      : []),
  ];
  return (
    <div className="space-y-10">
      <JsonLd data={songJsonLd(song, artists)} />
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <Artwork src={song.coverUrl} alt="" sizes="160px" className="w-40 shrink-0" header />
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{song.title}</h1>
          <p className="text-lg">
            {artists.length === 0
              ? song.artist
              : artistLinks(artists).map((artist, index) => (
                  <Fragment key={artist.href}>
                    {index > 0 && ", "}
                    <Link href={artist.href} className="hover:underline">
                      {artist.name}
                    </Link>
                  </Fragment>
                ))}
          </p>
          <p className="text-sm text-muted-foreground">
            {song.album && `${t("song.album", { album: song.album })} · `}
            {t("units.plays", { count: plays })} · {t("units.episodes", { count: episodes.length })}
            {versions.length > 0 && ` · ${t("song.allVersions", { count: allVersions })}`}
          </p>
          {origin.length > 0 && (
            <p className="text-sm text-muted-foreground">{origin.join(" · ")}</p>
          )}
          {show && (
            <Link
              href={statsHref(
                { show, artist: artists[0]?.name ?? null, song: songLabel(song) },
                "highlights",
              )}
              className="inline-block text-sm text-muted-foreground underline hover:text-foreground"
            >
              {t("stats.seeHighlights")}
            </Link>
          )}
        </div>
      </header>

      <section>
        <SectionHeading>{t("song.airings")}</SectionHeading>
        <DrillList
          above={["song"]}
          numbered={false}
          rows={episodes.map((episode) => airingRow(episode, t))}
        />
      </section>

      {versions.length > 0 && (
        <section>
          <SectionHeading>{t("song.otherVersions")}</SectionHeading>
          <DrillList above={["song"]} rows={versions.map((version) => songRow(version, t))} />
        </section>
      )}
    </div>
  );
}

/** The show whose episodes played the song most, for opening its highlights there. */
function mostPlayedShow(episodes: SongEpisode[]): string | null {
  const plays = new Map<string, number>();
  for (const episode of episodes) {
    if (episode.showSlug)
      plays.set(episode.showSlug, (plays.get(episode.showSlug) ?? 0) + episode.plays);
  }
  return [...plays].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}
