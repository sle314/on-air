import { FocusHighlights } from "@/stats/focus-section";
import type { HighlightsInput } from "@/stats/highlights-input";
import { Highlights } from "@/stats/highlights-section";
import { panelBase, RADIO_PANELS } from "@/stats/panel-request";
import { PanelScope } from "@/stats/panel-scope";
import type { ScopeEpisode, SongPair, SongTurn, StatsScope } from "@/stats/queries";
import type { StatsQuery } from "@/stats/stats-query";

/** The highlights of every song counted, or of one artist or song once picked. */
export function HighlightsTab({
  query,
  scope,
  input,
  together,
  inTurn,
  episodes,
  inRange,
  focusAmong,
}: {
  query: StatsQuery;
  scope: StatsScope;
  input: HighlightsInput;
  together: SongPair[];
  inTurn: SongTurn[];
  episodes: number;
  inRange: ScopeEpisode[];
  focusAmong: string[] | null;
}) {
  const { songs, artistSongs, artists, picked } = input;
  const { focus } = picked;
  const base = panelBase(query);
  return (
    // Keyed so a filter change, a client navigation, drops rows loaded for the old filters.
    <PanelScope key={base} api={RADIO_PANELS} base={base}>
      {focus ? (
        <FocusHighlights
          focus={focus}
          scope={scope}
          inRange={inRange}
          songs={artistSongs}
          among={focusAmong}
        />
      ) : (
        <Highlights
          songs={songs}
          artistSongs={artistSongs}
          artists={artists}
          together={together}
          inTurn={inTurn}
          episodes={episodes}
          scope={scope}
          inRange={inRange}
        />
      )}
    </PanelScope>
  );
}
