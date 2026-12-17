import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { episodePath, songPath } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { type AiredEpisode, type AiredIn, airedIn, sharedEpisodes } from "@/stats/aired-in";
import { songsByArtist } from "@/stats/focus";
import { DECADE_SONGS, decadeSongs } from "@/stats/highlights";
import { highlightsInput } from "@/stats/highlights-input";
import type { PanelRequest } from "@/stats/panel-request";
import type { PanelRow } from "@/stats/panel-row";
import { episodeLinks, type SongStat } from "@/stats/queries";
import { loadScope, loadStats, type QueryScope } from "@/stats/stats-data";

type PanelMessage = "units.plays" | "highlights.panel.times";

/** The rows a highlights popover lists, counted as its page counts them, or null when its
 * show, artist or song isn't counted there. Subjects are checked against the page's cached
 * songs and artists, so a made-up one never reaches a query of its own. */
export async function panelRows(
  { subject, query }: PanelRequest,
  t: Translate<PanelMessage>,
): Promise<PanelRow[] | null> {
  const show = (await listShows()).find((each) => each.slug === query.show);
  if (!show) return null;
  const scope = await loadScope(show.id, query);
  const input = highlightsInput(await loadStats(scope));
  const { focus } = input.picked;
  const countedSongs = new Set(input.artistSongs.map((song) => song.recording));
  const songRows = (songs: SongStat[], byline: boolean) =>
    songs.map((song) => songRow(song, byline, t));
  switch (subject.panel) {
    case "artist": {
      if (!input.artists.some((artist) => artist.id === subject.id)) return null;
      return songRows(songsByArtist(input.artistSongs).get(subject.id) ?? [], false);
    }
    case "decade": {
      if (focus?.kind === "song") return null;
      return focus
        ? songRows(decadeSongs(focus.songs, subject.start, focus.songs.length), false)
        : songRows(decadeSongs(input.songs, subject.start, DECADE_SONGS), true);
    }
    case "song": {
      if (!countedSongs.has(subject.rec)) return null;
      const aired = await airedOf(scope);
      return episodeRows(aired.get(subject.rec) ?? [], true, t);
    }
    case "pair": {
      if (!countedSongs.has(subject.rec) || !countedSongs.has(subject.with)) return null;
      const aired = await airedOf(scope);
      return episodeRows(sharedEpisodes(aired, subject.rec, [subject.with]), false, t);
    }
    case "alongside": {
      if (!focus || !countedSongs.has(subject.rec)) return null;
      const focused =
        focus.kind === "artist"
          ? focus.songs.map((song) => song.recording)
          : [focus.song.recording];
      const aired = await airedOf(scope);
      return episodeRows(sharedEpisodes(aired, subject.rec, focused), false, t);
    }
  }
}

const airedOf = async ({ counted, inRange }: QueryScope): Promise<AiredIn> =>
  airedIn(await episodeLinks(counted), inRange);

const songRow = (song: SongStat, byline: boolean, t: Translate<PanelMessage>): PanelRow => ({
  key: song.recording,
  kind: "song",
  href: songPath(song.slug),
  text: song.title,
  byline: byline ? song.artist : undefined,
  value: t("units.plays", { count: song.plays }),
});

/** `withPlays` is false for episodes shared by several songs, where one song's plays would
 * mislead. */
const episodeRows = (
  episodes: AiredEpisode[],
  withPlays: boolean,
  t: Translate<PanelMessage>,
): PanelRow[] =>
  episodes.map((episode) => ({
    key: String(episode.id),
    kind: "episode",
    href: episodePath(episode.id, episode.airDate),
    text: airDate(episode.airDate),
    hint: episode.title,
    value:
      withPlays && episode.plays > 1
        ? t("highlights.panel.times", { count: episode.plays })
        : undefined,
  }));
