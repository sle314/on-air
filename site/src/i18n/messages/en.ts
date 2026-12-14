import type { Messages } from "./types";

const plural = new Intl.PluralRules("en");

function count(n: number, one: string, other: string): string {
  return `${n.toLocaleString("en")} ${plural.select(n) === "one" ? one : other}`;
}

export const en: Messages = {
  site: {
    name: "Playlist archive",
    description: "Which songs radio shows played, and when.",
  },
  theme: {
    toggle: "Change theme",
    system: "System theme",
    light: "Light theme",
    dark: "Dark theme",
  },
  status: {
    loading: "Loading…",
  },
  notFound: {
    title: "Not found",
    body: "There is nothing at this address.",
    home: "Back to all shows",
  },
  error: {
    title: "Something went wrong",
    body: "The page could not be loaded. Try again in a moment.",
    retry: "Try again",
  },
  home: {
    title: "Shows",
    empty: "No shows yet.",
  },
  show: {
    progress: (analysed, listed) =>
      `${analysed.toLocaleString("en")} of ${count(listed, "episode", "episodes")} analysed`,
    incomplete: (n) => `${n.toLocaleString("en")} incomplete`,
    topSongs: "Most played songs",
    topArtists: "Most played artists",
    latestEpisodes: "Latest episodes",
    allEpisodes: "All episodes",
    notAnalysed: "No episode of this show has been analysed yet.",
    noSongs: "No songs have been recognised in this show's episodes yet.",
    lastAired: (date) => `last ${date}`,
  },
  episode: {
    incomplete: "Incomplete",
    notAnalysed: "Not analysed yet",
    tracklist: "Songs played",
    noSongs: "No songs were recognised in this episode.",
    notAnalysedBody: "This episode has not been analysed yet, so its songs are not known.",
    incompleteBody: (failed, clips) =>
      `${count(failed, "clip", "clips")} of ${clips.toLocaleString("en")} could not be checked, so some songs may be missing.`,
    approximate: "Times are approximate: songs are recognised from short clips.",
    listen: "Listen to the episode",
  },
  episodes: {
    title: (show) => `${show}: all episodes`,
    empty: "No episodes listed yet.",
  },
  song: {
    album: (album) => `from ${album}`,
    airings: "Where it was played",
    at: (time) => `at ${time}`,
    guestMix: "Not part of a show",
    otherVersions: "Other versions",
    allVersions: (plays) => `${count(plays, "play", "plays")} of all versions`,
  },
  search: {
    label: "Search songs and artists",
    searching: "Searching…",
    title: "Search",
    results: (query) => `Results for “${query}”`,
    songs: "Songs",
    artists: "Artists",
    none: "Nothing played matches that.",
    tooShort: "Type at least two letters or digits.",
  },
  artist: {
    songs: "Songs played",
    span: (first, last) =>
      first === last ? `played on ${first}` : `played from ${first} to ${last}`,
  },
  units: {
    episodes: (n) => count(n, "episode", "episodes"),
    plays: (n) => count(n, "play", "plays"),
    songs: (n) => count(n, "song", "songs"),
  },
};
