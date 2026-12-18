import { FocusField, FocusHighlights } from "@/stats/focus-section";
import type { HighlightsInput } from "@/stats/highlights-input";
import { Highlights } from "@/stats/highlights-section";
import { HighlightsTabStack } from "@/stats/highlights-tab.style";
import { panelBase } from "@/stats/panel-request";
import { PanelScope } from "@/stats/panel-scope";
import type { SongPair, StatsScope } from "@/stats/queries";
import type { StatsQuery } from "@/stats/stats-query";

/** The highlights of every song counted, or of one artist or song once picked. */
export function HighlightsTab({
  query,
  scope,
  input,
  together,
  episodes,
}: {
  query: StatsQuery;
  scope: StatsScope;
  input: HighlightsInput;
  together: SongPair[];
  episodes: number;
}) {
  const { songs, artistSongs, artists, picked } = input;
  const { focus } = picked;
  const base = panelBase(query);
  return (
    <HighlightsTabStack>
      <FocusField query={query} songs={songs} artists={artists} picked={picked} />
      {/* Keyed so a filter change, a client navigation, drops rows loaded for the old filters. */}
      <PanelScope key={base} base={base}>
        {focus ? (
          <FocusHighlights focus={focus} scope={scope} songs={artistSongs} />
        ) : (
          <Highlights songs={songs} artists={artists} together={together} episodes={episodes} />
        )}
      </PanelScope>
    </HighlightsTabStack>
  );
}
