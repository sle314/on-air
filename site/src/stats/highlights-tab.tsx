import type { AiredIn } from "@/stats/aired-in";
import { findPicked } from "@/stats/focus";
import { FocusField, FocusHighlights } from "@/stats/focus-section";
import { Highlights } from "@/stats/highlights-section";
import type { ArtistStat, SongPair, SongStat, StatsScope } from "@/stats/queries";
import type { StatsQuery } from "@/stats/stats-query";

/** The highlights of every song counted, or of one artist or song once picked. */
export function HighlightsTab({
  query,
  scope,
  songs,
  artistSongs,
  artists,
  together,
  episodes,
  aired,
}: {
  query: StatsQuery;
  scope: StatsScope;
  songs: SongStat[];
  /** The songs artists are counted from: a country filter keeps artists by their own
   * country, so their songs from elsewhere still count for them. */
  artistSongs: SongStat[];
  artists: ArtistStat[];
  together: SongPair[];
  episodes: number;
  aired: AiredIn;
}) {
  const picked = findPicked(query.artist, query.song, artistSongs, artists);
  const { focus } = picked;
  return (
    <div className="space-y-6">
      <FocusField query={query} songs={songs} artists={artists} picked={picked} />
      {focus ? (
        <FocusHighlights focus={focus} scope={scope} songs={artistSongs} aired={aired} />
      ) : (
        <Highlights
          songs={songs}
          artistSongs={artistSongs}
          artists={artists}
          together={together}
          episodes={episodes}
          aired={aired}
        />
      )}
    </div>
  );
}
