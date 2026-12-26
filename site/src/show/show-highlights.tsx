import { getTranslations } from "next-intl/server";
import { DetailHighlightsLink } from "@/shared/detail-page";
import { ListNote } from "@/shared/list-page";
import type { ShowSummary } from "@/show/queries";
import { showHighlightsView } from "@/show/show-highlights.helpers";
import { LISTED } from "@/stats/highlights";
import { HighlightsTab } from "@/stats/highlights-tab";
import { airedInTurn, playedTogether } from "@/stats/queries";
import { loadScope, loadStats } from "@/stats/stats-data";
import { StatsBody, StatsResults } from "@/stats/stats-frame";
import { parseStatsQuery } from "@/stats/stats-query";
import { statsView } from "@/stats/stats-view.helpers";

/** A show's highlights over every analysed episode, as a band's Highlights tab shows its own;
 * the stats page filters them. */
export async function ShowHighlights({ show }: { show: ShowSummary }) {
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const scope = await loadScope(show.id, parseStatsQuery({ show: show.slug }));
  const data = await loadStats(scope);
  const stats = statsView({ tab: "highlights", show, data, t, tc });
  const view = showHighlightsView(show, t);
  const [together, inTurn] = stats.highlights
    ? await Promise.all([
        playedTogether(scope.counted, stats.pairsAmong, LISTED),
        airedInTurn(scope.counted, stats.pairsAmong, LISTED),
      ])
    : [[], []];
  return (
    <StatsBody>
      <StatsResults
        applied={
          <DetailHighlightsLink href={view.filterHref}>{view.filterText}</DetailHighlightsLink>
        }
        counted={stats.countedLine}
      >
        {stats.emptyNote ? (
          <ListNote>{stats.emptyNote}</ListNote>
        ) : (
          stats.highlights && (
            <HighlightsTab
              query={data.query}
              scope={data.counted}
              input={stats.highlights}
              together={together}
              inTurn={inTurn}
              episodes={data.countedEpisodes}
              inRange={data.inRange}
              focusAmong={stats.focusAmong}
            />
          )
        )}
      </StatsResults>
    </StatsBody>
  );
}
