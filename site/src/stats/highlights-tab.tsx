import type { AiredIn } from "@/stats/aired-in";
import { FocusField, FocusHighlights } from "@/stats/focus-section";
import type { HighlightsInput } from "@/stats/highlights-input";
import { Highlights } from "@/stats/highlights-section";
import type { SongPair, StatsScope } from "@/stats/queries";
import type { StatsQuery } from "@/stats/stats-query";

/** The highlights of every song counted, or of one artist or song once picked. */
export function HighlightsTab({
  query,
  scope,
  input,
  together,
  episodes,
  aired,
}: {
  query: StatsQuery;
  scope: StatsScope;
  input: HighlightsInput;
  together: SongPair[];
  episodes: number;
  aired: AiredIn;
}) {
  const { songs, artistSongs, artists, picked } = input;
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
