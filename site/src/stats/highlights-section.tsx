import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  AgesCard,
  DecadesCard,
  EvergreensCard,
  NewcomersCard,
  StreaksCard,
} from "@/stats/highlight-cards";
import { Shares } from "@/stats/highlight-charts";
import { Card, Glance } from "@/stats/highlight-layout";
import { Entry, EpisodeName, Ranked, SongEntries, SongName } from "@/stats/highlight-lists";
import type { Opened } from "@/stats/highlight-lists.helpers";
import { firstAirings, highlightsView } from "@/stats/highlights-section.helpers";
import {
  HighlightCards,
  HighlightsBox,
  OverTime,
  PairedSongs,
  TypicalYear,
} from "@/stats/highlights-section.style";
import {
  type ArtistStat,
  episodeEnds,
  episodeLinks,
  type ScopeEpisode,
  type SongPair,
  type SongStat,
  type SongTurn,
  type StatsScope,
  songStats,
} from "@/stats/queries";

export async function Highlights({
  songs,
  artistSongs,
  artists,
  together,
  inTurn,
  episodes,
  scope,
  inRange,
}: {
  songs: SongStat[];
  artistSongs: SongStat[];
  artists: ArtistStat[];
  together: SongPair[];
  inTurn: SongTurn[];
  episodes: number;
  scope: StatsScope;
  inRange: ScopeEpisode[];
}) {
  const [t, tf, tu, tc, links, ends, everyDate] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("highlights.figure"),
    getTranslations("units"),
    getTranslations("countries"),
    episodeLinks(scope),
    episodeEnds(scope),
    songStats({ series: scope.series }),
  ]);
  const view = highlightsView({
    songs,
    artistSongs,
    artists,
    together,
    inTurn,
    episodes,
    inRange,
    links,
    ends,
    firstEver: firstAirings(everyDate),
    t,
    tf,
    tu,
    tc,
  });
  return (
    <HighlightsBox label={t("label")}>
      <Glance
        title={t("glance")}
        beside={
          view.decades && (
            <DecadesCard found={view.decades} t={t}>
              {view.typicalYear && <TypicalYear>{view.typicalYear}</TypicalYear>}
            </DecadesCard>
          )
        }
        figures={view.figures}
      />
      {view.overTime && (
        <OverTime>
          {view.newcomers && <NewcomersCard found={view.newcomers} t={t} />}
          {view.ages && <AgesCard found={view.ages} t={t} />}
        </OverTime>
      )}
      <HighlightCards>
        {view.favourites && (
          <Card title={t("favourites")} note={t("favouritesNote")}>
            <ArtistEntries found={view.favourites} />
          </Card>
        )}
        {view.catalogues && (
          <Card title={t("catalogues")} note={t("cataloguesNote")}>
            <ArtistEntries found={view.catalogues} />
          </Card>
        )}
        {view.missing && (
          <Card title={t("missing")} note={t("missingNote")}>
            <ArtistEntries found={view.missing} />
          </Card>
        )}
        {view.heardOnce && (
          <Card title={t("heardOnce")} note={t("heardOnceNote")}>
            <ArtistEntries found={view.heardOnce} />
          </Card>
        )}
        {view.oldest && (
          <Card title={t("oldest")} note={t("oldestNote")}>
            <SongEntries found={view.oldest} value={view.oldestYear} opens={view.songOpens} />
          </Card>
        )}
        {view.evergreens && (
          <EvergreensCard songs={view.evergreens} plays={view.playCount} dated t={t} />
        )}
        {view.pairs && (
          <Card title={t("together")} note={t("togetherNote")}>
            <SongPairs found={view.pairs} />
          </Card>
        )}
        {view.inTurn && (
          <Card title={t("inTurn")} note={t("inTurnNote")}>
            <SongPairs found={view.inTurn} />
          </Card>
        )}
        {view.openers && (
          <Card title={t("openers")} note={t("openersNote")}>
            <SongEntries found={view.openers} value={view.episodeCount} opens={view.openerOpens} />
          </Card>
        )}
        {view.closers && (
          <Card title={t("closers")} note={t("closersNote")}>
            <SongEntries found={view.closers} value={view.episodeCount} opens={view.closerOpens} />
          </Card>
        )}
        {view.streaks && <StreaksCard found={view.streaks} t={t} />}
        {view.seasonal && (
          <Card title={t("seasonal")} note={t("seasonalNote")}>
            <SongEntries found={view.seasonal} value={view.seasonMonth} opens={view.songOpens} />
          </Card>
        )}
        {view.widestYears && (
          <Card title={t("widestYears")} note={t("widestYearsNote")}>
            <EpisodeEntries found={view.widestYears} />
          </Card>
        )}
        {view.widestCountries && (
          <Card title={t("widestCountries")} note={t("widestCountriesNote")}>
            <EpisodeEntries found={view.widestCountries} />
          </Card>
        )}
      </HighlightCards>
      <HighlightCards>
        {view.countries && (
          <Card title={t("countries")} note={t("countriesNote")}>
            <Shares shares={view.countries} opens={view.shareOpens("country")} t={t} />
          </Card>
        )}
        {view.genres && (
          <Card title={t("genres")}>
            <Shares shares={view.genres} opens={view.shareOpens("genre")} t={t} />
          </Card>
        )}
        {view.labels && (
          <Card title={t("labels")}>
            <Shares shares={view.labels} opens={view.shareOpens("label")} t={t} />
          </Card>
        )}
      </HighlightCards>
    </HighlightsBox>
  );
}

type ArtistEntry = ReturnType<typeof highlightsView>["missing"] extends (infer T)[] | null
  ? T
  : never;

/** Artists linking to their pages, each count opening the songs it counts. */
function ArtistEntries({ found }: { found: ArtistEntry[] }) {
  return (
    <Ranked>
      {found.map((artist) => (
        <Entry
          key={artist.id}
          name={<Link href={artist.href}>{artist.name}</Link>}
          value={artist.value}
          opens={artist.opens}
        />
      ))}
    </Ranked>
  );
}

/** Two songs to an entry, the first above the second. */
function SongPairs({
  found,
}: {
  found: { key: string; first: SongStat; second: SongStat; value: string; opens?: Opened }[];
}) {
  return (
    <Ranked>
      {found.map((pair) => (
        <Entry
          key={pair.key}
          name={
            <PairedSongs>
              <SongName song={pair.first} />
              <SongName song={pair.second} />
            </PairedSongs>
          }
          value={pair.value}
          opens={pair.opens}
        />
      ))}
    </Ranked>
  );
}

function EpisodeEntries({
  found,
}: {
  found: {
    key: number;
    href: string;
    title: string;
    day: string;
    value: string;
    opens: Opened;
  }[];
}) {
  return (
    <Ranked>
      {found.map((episode) => (
        <Entry
          key={episode.key}
          name={<EpisodeName href={episode.href} title={episode.title} day={episode.day} />}
          value={episode.value}
          opens={episode.opens}
        />
      ))}
    </Ranked>
  );
}
