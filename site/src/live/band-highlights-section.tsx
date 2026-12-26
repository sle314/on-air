import { getTranslations } from "next-intl/server";
import { bandHighlightsView } from "@/live/band-highlights.helpers";
import { BandHighlightsBox } from "@/live/band-highlights-section.style";
import { BandListCard } from "@/live/band-list-card";
import { liveScope } from "@/live/live-songs-page.helpers";
import { bandAlbums, bandSetlists, concertList, type LiveSeries, type Tour } from "@/live/queries";
import { EVERY_DATE, tourInAddress } from "@/live/tours.helpers";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { ListNote } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";
import { Bars, Shares } from "@/stats/highlight-charts";
import { Card, CardGrid, Glance } from "@/stats/highlight-layout";
import { songStats } from "@/stats/queries";

/** A band's live highlights, over every concert or the tour the address picks. */
export async function BandHighlights({
  band,
  tours,
  searchParams,
}: {
  band: LiveSeries;
  tours: Tour[];
  /** Awaited here, so only the highlights wait for the request. */
  searchParams: Promise<SearchParams>;
}) {
  const tour = tourInAddress(await searchParams, tours);
  const [t, th, tc, plays, songs, concerts, albums] = await Promise.all([
    getTranslations(),
    getTranslations("highlights"),
    getTranslations("countries"),
    bandSetlists(band.id, tour),
    songStats(liveScope(band.id, EVERY_DATE, tour)),
    concertList(band.id, tour),
    bandAlbums(band.id),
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

export function BandHighlightsLoading() {
  return (
    <LoadingPage layout="table">
      <SkeletonGrid rows={2} variant="line" width="controls" />
      <SkeletonGrid rows={12} variant="line" />
    </LoadingPage>
  );
}
