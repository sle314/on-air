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
import { Entry, Ranked, SongEntries, SongName } from "@/stats/highlight-lists";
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
  type StatsScope,
  songStats,
} from "@/stats/queries";

export async function Highlights({
  songs,
  artists,
  together,
  episodes,
  scope,
  inRange,
}: {
  songs: SongStat[];
  artists: ArtistStat[];
  together: SongPair[];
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
    songStats({ show: scope.show }),
  ]);
  const view = highlightsView({
    songs,
    artists,
    together,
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
            <Ranked>
              {view.favourites.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artist.href}>{artist.name}</Link>}
                  value={artist.value}
                  opens={artist.opens}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {view.catalogues && (
          <Card title={t("catalogues")} note={t("cataloguesNote")}>
            <Ranked>
              {view.catalogues.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artist.href}>{artist.name}</Link>}
                  value={artist.value}
                  opens={artist.opens}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {view.oldest && (
          <Card title={t("oldest")} note={t("oldestNote")}>
            <SongEntries found={view.oldest} value={view.oldestYear} />
          </Card>
        )}
        {view.evergreens && (
          <EvergreensCard songs={view.evergreens} plays={view.playCount} dated t={t} />
        )}
        {view.pairs && (
          <Card title={t("together")} note={t("togetherNote")}>
            <Ranked>
              {view.pairs.map((pair) => (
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
          </Card>
        )}
        {view.openers && (
          <Card title={t("openers")} note={t("openersNote")}>
            <SongEntries found={view.openers} value={view.episodeCount} />
          </Card>
        )}
        {view.closers && (
          <Card title={t("closers")} note={t("closersNote")}>
            <SongEntries found={view.closers} value={view.episodeCount} />
          </Card>
        )}
        {view.streaks && <StreaksCard found={view.streaks} t={t} />}
      </HighlightCards>
      <HighlightCards>
        {view.countries && (
          <Card title={t("countries")} note={t("countriesNote")}>
            <Shares shares={view.countries} t={t} />
          </Card>
        )}
        {view.genres && (
          <Card title={t("genres")}>
            <Shares shares={view.genres} t={t} />
          </Card>
        )}
        {view.labels && (
          <Card title={t("labels")}>
            <Shares shares={view.labels} t={t} />
          </Card>
        )}
      </HighlightCards>
    </HighlightsBox>
  );
}
