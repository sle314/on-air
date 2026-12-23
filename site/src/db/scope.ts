/** Which events stats count: any mix of one series (a radio show's episodes, or a band's
 * concerts), an air date range and picked events. Without a series, every radio episode. */
export interface StatsScope {
  series?: number;
  /** First and last air day counted, as "2026-01-31". */
  from?: string;
  to?: string;
  episodes?: number[];
  /** One tour of a band's concerts. */
  tour?: number;
}

/** What a song must be to count: matching the search when there is one, of one of the genres
 * when any are named, and released within the years when either end is set. */
export interface SongFilter {
  /** Words that its title, artists, label or genre must hold between them, as typed. */
  search: string | null;
  genres: string[];
  releasedFrom: number | null;
  releasedTo: number | null;
}

export const ANY_SONG: SongFilter = {
  search: null,
  genres: [],
  releasedFrom: null,
  releasedTo: null,
};

/** What an opened row's children are kept to: the episodes its list counts and, on the stats
 * page, the songs its filters keep, so a row and what it opens to agree. */
export type ChildScope = StatsScope & SongFilter & PickedSongs;

/** With an artist or song picked on the stats page: only the songs crediting that artist, or
 * only that song, so an artist row counted from them opens to them alone. */
export interface PickedSongs {
  creditedWith?: number;
  track?: number;
}
