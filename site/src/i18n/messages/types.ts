type Count = (n: number) => string;

export interface Messages {
  site: { name: string; description: string };
  theme: { toggle: string; system: string; light: string; dark: string };
  status: { loading: string };
  notFound: { title: string; body: string; home: string };
  error: { title: string; body: string; retry: string };
  home: { title: string; empty: string };
  show: {
    progress: (analysed: number, listed: number) => string;
    incomplete: Count;
    topSongs: string;
    topArtists: string;
    latestEpisodes: string;
    allEpisodes: string;
    notAnalysed: string;
    noSongs: string;
    lastAired: (date: string) => string;
    songs: Count;
  };
  episode: {
    incomplete: string;
    notAnalysed: string;
    tracklist: string;
    noSongs: string;
    notAnalysedBody: string;
    incompleteBody: (failed: number, clips: number) => string;
    approximate: string;
    listen: string;
  };
  episodes: { title: (show: string) => string; empty: string };
  units: { episodes: Count; plays: Count };
}
