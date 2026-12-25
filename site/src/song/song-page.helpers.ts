import { type FormerText, localCountryName } from "@/countries/names";
import type { CreditedArtist } from "@/db/sql";
import { songFavoriteName } from "@/favorites/favorites.helpers";
import type { Translate } from "@/i18n/index";
import { locale } from "@/i18n/index";
import { airingRow, type RowMessage, songRow } from "@/list/rows";
import { type PlayedLiveText, playedLiveRows } from "@/live/played-live.helpers";
import type { LivePerformance } from "@/live/queries";
import { artistPath } from "@/shared/urls";
import type { Song, SongEpisode, SongVersion } from "@/song/queries";
import { songLabel } from "@/stats/focus";
import { statsHref } from "@/stats/stats-query";

type SongPageText = Translate<
  | RowMessage
  | "song.album"
  | "units.episodes"
  | "song.allVersions"
  | "song.firstReleased"
  | "song.firstReleasedIn"
  | "song.firstReleasedYearIn"
  | "song.notAired"
>;

/** The show whose episodes played the song most, for opening its highlights there. */
function mostPlayedShow(episodes: SongEpisode[]): string | null {
  const plays = new Map<string, number>();
  for (const episode of episodes) {
    if (episode.showSlug)
      plays.set(episode.showSlug, (plays.get(episode.showSlug) ?? 0) + episode.plays);
  }
  return (
    [...plays].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], locale))[0]?.[0] ?? null
  );
}

/** When and where the song first came out; where only when that differs from its countries. */
function firstRelease(song: Song, t: SongPageText, tc: FormerText): string[] {
  const year = song.firstReleased?.slice(0, 4);
  const elsewhere =
    song.firstReleasedIn && !song.countries.includes(song.firstReleasedIn)
      ? localCountryName(song.firstReleasedIn, tc)
      : null;
  if (year && elsewhere) return [t("song.firstReleasedYearIn", { year, country: elsewhere })];
  if (year) return [t("song.firstReleased", { year })];
  if (elsewhere) return [t("song.firstReleasedIn", { country: elsewhere })];
  return [];
}

export function songPageView({
  song,
  artists,
  episodes,
  versions,
  live = [],
  artistPages,
  t,
  tc,
}: {
  song: Song;
  artists: CreditedArtist[];
  /** A song played only live may credit someone with no page, so it links only these. */
  artistPages: readonly string[];
  episodes: SongEpisode[];
  versions: SongVersion[];
  /** The bands that played it live, when concerts are loaded. */
  live?: LivePerformance[];
  t: SongPageText & PlayedLiveText;
  tc: FormerText;
}) {
  const plays = episodes.reduce((sum, episode) => sum + episode.plays, 0);
  const withPage = new Set(artistPages);
  const allVersions = versions.reduce((sum, version) => sum + version.plays, plays);
  const show = mostPlayedShow(episodes);
  const origin = [
    ...song.countries.map((code) => localCountryName(code, tc)),
    ...firstRelease(song, t, tc),
  ];
  return {
    favorite: { kind: "song", ref: song.slug } as const,
    favoriteName: songFavoriteName(song, t),
    playedLive: live.length > 0 ? playedLiveRows(live, "band", t) : null,
    artists:
      artists.length === 0
        ? null
        : artists.map((artist, index) => ({
            key: artist.slug,
            name: artist.name,
            href: withPage.has(artist.slug) ? artistPath(artist.slug) : null,
            separated: index > 0,
          })),
    album: song.album ? `${t("song.album", { album: song.album })} · ` : null,
    radio:
      episodes.length === 0
        ? t("song.notAired")
        : `${t("units.plays", { count: plays })} · ${t("units.episodes", { count: episodes.length })}`,
    allVersions: versions.length > 0 ? ` · ${t("song.allVersions", { count: allVersions })}` : null,
    origin: origin.length > 0 ? origin.join(" · ") : null,
    highlightsHref: show
      ? statsHref(
          {
            show,
            artist: artists[0]?.name ?? null,
            artistId: artists[0]?.id ?? null,
            song: songLabel(song),
            recording: song.recording,
          },
          "highlights",
        )
      : null,
    airings: episodes.length === 0 ? null : episodes.map((episode) => airingRow(episode, t)),
    versions: versions.length > 0 ? versions.map((version) => songRow(version, t)) : null,
  };
}
