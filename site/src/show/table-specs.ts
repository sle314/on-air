import type { EpisodeSummary } from "@/episode/queries";
import {
  alphabetical,
  byOrder,
  earliest,
  latest,
  lowest,
  most,
  type TableSpec,
} from "@/list/table";
import type { ArtistStat, SongStat } from "@/stats/queries";

const titleKey = (song: SongStat) => song.songKey.split("|")[1] ?? "";

/** The artist a song is filed under: the first one its row links, else its credit text. */
const songArtistKey = (song: SongStat) =>
  song.artists[0]?.nameKey ?? song.songKey.split("|")[0] ?? "";

export const SONG_TABLE: TableSpec<SongStat, "plays" | "recent" | "title" | "artist"> = {
  sorts: ["plays", "recent", "title", "artist"],
  order: {
    plays: byOrder(
      most((s) => s.plays),
      latest((s) => s.lastAired),
      alphabetical(titleKey),
      lowest((s) => s.trackId),
    ),
    recent: byOrder(
      latest((s) => s.lastAired),
      most((s) => s.plays),
      alphabetical(titleKey),
      lowest((s) => s.trackId),
    ),
    title: byOrder(
      alphabetical(titleKey),
      most((s) => s.plays),
      lowest((s) => s.trackId),
    ),
    artist: byOrder(
      alphabetical(songArtistKey),
      alphabetical(titleKey),
      lowest((s) => s.trackId),
    ),
  },
  letterKey: songArtistKey,
  ranks: true,
  countriesOf: (song) => song.countries,
  dated: true,
};

export const ARTIST_TABLE: TableSpec<ArtistStat, "plays" | "recent" | "name"> = {
  sorts: ["plays", "recent", "name"],
  order: {
    plays: byOrder(
      most((a) => a.plays),
      latest((a) => a.lastAired),
      alphabetical((a) => a.nameKey),
      lowest((a) => a.id),
    ),
    recent: byOrder(
      latest((a) => a.lastAired),
      most((a) => a.plays),
      alphabetical((a) => a.nameKey),
      lowest((a) => a.id),
    ),
    name: byOrder(
      alphabetical((a) => a.nameKey),
      most((a) => a.plays),
      lowest((a) => a.id),
    ),
  },
  letterKey: (artist) => artist.nameKey,
  ranks: true,
  countriesOf: (artist) => artist.countries,
  dated: true,
};

export const EPISODE_TABLE: TableSpec<EpisodeSummary, "newest" | "oldest"> = {
  sorts: ["newest", "oldest"],
  order: {
    newest: byOrder(
      latest((e) => e.airDate),
      most((e) => e.id),
    ),
    oldest: byOrder(
      earliest((e) => e.airDate),
      lowest((e) => e.id),
    ),
  },
  ranks: false,
  dated: true,
};
