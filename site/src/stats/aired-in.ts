import type { EpisodeLink, ScopeEpisode, ShowSong } from "@/stats/queries";

export interface AiredEpisode {
  id: number;
  title: string;
  airDate: string;
  /** How often the song aired in it. */
  plays: number;
}

/** The episodes each song aired in, newest first, by recording. */
export type AiredIn = ReadonlyMap<string, AiredEpisode[]>;

export function airedIn(links: EpisodeLink[], episodes: ScopeEpisode[]): AiredIn {
  const byId = new Map(episodes.map((episode) => [episode.id, episode]));
  const found = new Map<string, AiredEpisode[]>();
  for (const link of links) {
    const episode = byId.get(link.episode);
    if (!episode) continue;
    const aired = found.get(link.recording) ?? [];
    aired.push({
      id: episode.id,
      title: episode.title,
      airDate: episode.airDate,
      plays: link.plays,
    });
    found.set(link.recording, aired);
  }
  for (const aired of found.values()) {
    aired.sort((a, b) => b.airDate.localeCompare(a.airDate) || b.id - a.id);
  }
  return found;
}

/** The episodes `recording` aired in that any of `others` aired in too. */
export function sharedEpisodes(
  aired: AiredIn,
  recording: string,
  others: readonly string[],
): AiredEpisode[] {
  const theirs = new Set(others.flatMap((other) => (aired.get(other) ?? []).map(({ id }) => id)));
  return (aired.get(recording) ?? []).filter(({ id }) => theirs.has(id));
}

/** Each artist's songs, most played first, by artist id. */
export function songsByArtist(songs: ShowSong[]): ReadonlyMap<number, ShowSong[]> {
  const found = new Map<number, ShowSong[]>();
  for (const song of songs.toSorted(
    (a, b) => b.plays - a.plays || a.title.localeCompare(b.title),
  )) {
    for (const artist of song.artists) {
      const theirs = found.get(artist.id) ?? [];
      theirs.push(song);
      found.set(artist.id, theirs);
    }
  }
  return found;
}
