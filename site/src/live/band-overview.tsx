import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { artistsWithPage } from "@/artist/queries";
import { OverviewList, OverviewListLoading } from "@/drill/overview-list";
import { bandOverviewView } from "@/live/band-overview.helpers";
import { CONCERT_TABLE } from "@/live/concerts.helpers";
import { liveScope } from "@/live/live-songs-page.helpers";
import { concertList, type LiveSeries } from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";
import { ListColumns, ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import type { SearchParams } from "@/shared/urls";
import { SONG_TABLE } from "@/show/table-specs";
import { songStats } from "@/stats/queries";

/** The song table's spec without its country filter, which here would ask where songs come
 * from rather than where concerts were. */
const OVERVIEW_SONGS = { ...SONG_TABLE, countriesOf: undefined };
const OVERVIEW_CONCERTS = { ...CONCERT_TABLE, countriesOf: undefined };

/** A band's most played songs and latest concerts, side by side as a show's lists are. */
export async function BandOverview({
  band,
  searchParams,
}: {
  band: LiveSeries;
  searchParams: Promise<SearchParams>;
}) {
  const [t, tc, artists, songs, concerts] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    artistsWithPage(),
    songStats(liveScope(band.id, EVERY_DATE)),
    concertList(band.id),
  ]);
  const view = bandOverviewView(band, songs, { artists }, t, tc);
  return (
    <ListColumns>
      <section>
        <SectionHeading all={view.songs.all}>{view.songs.title}</SectionHeading>
        {view.songs.noSongs ? (
          <ListNote>{view.songs.emptyText}</ListNote>
        ) : (
          <Suspense fallback={<OverviewListLoading />}>
            <OverviewList
              searchParams={searchParams}
              param="songs"
              base={view.base}
              rows={songs}
              spec={OVERVIEW_SONGS}
              toRow={view.songs.toRow}
              label={view.songs.pagesLabel}
            />
          </Suspense>
        )}
      </section>
      <section>
        <SectionHeading all={view.concerts.all}>{view.concerts.title}</SectionHeading>
        <Suspense fallback={<OverviewListLoading />}>
          <OverviewList
            searchParams={searchParams}
            param="concerts"
            base={view.base}
            rows={concerts}
            spec={OVERVIEW_CONCERTS}
            numbered={false}
            toRow={view.concerts.toRow}
            label={view.concerts.pagesLabel}
          />
        </Suspense>
      </section>
    </ListColumns>
  );
}
