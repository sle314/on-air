import { getTranslations } from "next-intl/server";
import { bandHighlightsView } from "@/live/band-highlights.helpers";
import { BandHighlightsBox } from "@/live/band-highlights-section.style";
import { BandListCard } from "@/live/band-list-card";
import type { BandAlbum, ConcertSummary, LiveSeries, SetlistPlay } from "@/live/queries";
import { ListNote } from "@/shared/list-page";
import { Bars, Shares } from "@/stats/highlight-charts";
import { Card, CardGrid, Glance } from "@/stats/highlight-layout";
import type { SongStat } from "@/stats/queries";

/** A band's live highlights over the concerts, plays and songs its filters kept. */
export async function BandHighlights({
  band,
  plays,
  songs,
  concerts,
  albums,
}: {
  band: LiveSeries;
  plays: SetlistPlay[];
  songs: SongStat[];
  concerts: ConcertSummary[];
  albums: BandAlbum[];
}) {
  const [t, th, tc] = await Promise.all([
    getTranslations(),
    getTranslations("highlights"),
    getTranslations("countries"),
  ]);
  const view = bandHighlightsView({ band, plays, songs, concerts, albums, t, tc });
  if (view.empty) return <ListNote>{view.emptyText}</ListNote>;
  return (
    <BandHighlightsBox>
      <Glance
        title={view.glanceTitle}
        figures={view.figures}
        beside={
          <Card title={view.years.title} note={view.years.note}>
            <Bars
              bars={view.years.bars}
              column={view.years.column}
              valueColumn={view.years.valueColumn}
              t={th}
            />
          </Card>
        }
      />
      <CardGrid>
        <Card title={view.countries.title} note={view.countries.note}>
          <Shares shares={view.countries.shares} t={th} />
        </Card>
        <Card title={view.debutYears.title} note={view.debutYears.note}>
          <Bars
            bars={view.debutYears.bars}
            column={view.debutYears.column}
            valueColumn={view.debutYears.valueColumn}
            t={th}
          />
        </Card>
        {view.lists.map((list) => (
          <BandListCard key={list.key} list={list} />
        ))}
      </CardGrid>
    </BandHighlightsBox>
  );
}
