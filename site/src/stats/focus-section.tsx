import { getTranslations } from "next-intl/server";
import type { Focus, Picked } from "@/stats/focus";
import { FocusPicker } from "@/stats/focus-picker";
import {
  focusFieldView,
  focusHighlightsView,
  focusRecordings,
} from "@/stats/focus-section.helpers";
import {
  FocusArtistLink,
  FocusCards,
  FocusFieldStack,
  FocusNotFound,
  FocusSection,
  FocusTitle,
} from "@/stats/focus-section.style";
import { DecadesCard, EvergreensCard, StreaksCard } from "@/stats/highlight-cards";
import { Bars } from "@/stats/highlight-charts";
import { Card, Glance } from "@/stats/highlight-layout";
import { SongEntries, SongName } from "@/stats/highlight-lists";
import { LISTED } from "@/stats/highlights";
import {
  type ArtistStat,
  airedAlongside,
  airingsByYear,
  episodeEnds,
  episodeLinks,
  neighbours,
  type ScopeEpisode,
  type SongStat,
  type StatsScope,
} from "@/stats/queries";
import type { StatsQuery, StatsTab } from "@/stats/stats-query";

/** The artist and song fields, and a word when a picked one didn't air. */
export async function FocusField({
  query,
  tab,
  picked,
  songs,
  artists,
}: {
  query: StatsQuery;
  tab: StatsTab;
  picked: Picked;
  songs: SongStat[];
  artists: ArtistStat[];
}) {
  const t = await getTranslations("highlights.focus");
  const view = focusFieldView(query, tab, picked, songs, artists, t);
  return (
    <FocusFieldStack>
      <FocusPicker
        artist={view.artist}
        song={view.song}
        artists={view.artists}
        songs={view.songs}
        songArtists={view.songArtists}
        href={view.href}
        text={view.text}
      />
      {view.missing.map((missing) => (
        <FocusNotFound key={missing.name}>{missing.note}</FocusNotFound>
      ))}
    </FocusFieldStack>
  );
}

/** What stands out about one artist or song in the counted episodes. */
export async function FocusHighlights({
  focus,
  scope,
  inRange,
  songs,
  among,
}: {
  focus: Focus;
  scope: StatsScope;
  /** The songs the filters keep, to list among; null when they keep every song. */
  among: string[] | null;
  /** The analysed episodes of the range, which tell which episodes aired in a row. */
  inRange: ScopeEpisode[];
  songs: SongStat[];
}) {
  const [t, tf, tg, tu] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("highlights.focus"),
    getTranslations("highlights.figure"),
    getTranslations("units"),
  ]);
  const recordings = focusRecordings(focus);
  const [years, alongside, around, links, ends] = await Promise.all([
    airingsByYear(scope, recordings.counted),
    airedAlongside(scope, recordings.counted, among, LISTED),
    recordings.song ? neighbours(scope, recordings.song, among, LISTED) : null,
    episodeLinks(scope),
    episodeEnds(scope),
  ]);
  const view = focusHighlightsView({
    focus,
    songs,
    years,
    alongside,
    around,
    inRange,
    links,
    ends,
    t,
    tf,
    tg,
    tu,
  });
  return (
    <FocusSection label={t("label")}>
      <FocusTitle>
        {view.artistLink ? (
          <FocusArtistLink href={view.artistLink.href}>{view.artistLink.name}</FocusArtistLink>
        ) : (
          view.song && <SongName song={view.song} />
        )}
      </FocusTitle>
      <Glance
        title={t("glance")}
        beside={[
          view.yearBars && (
            <Card key="years" title={tf("byYear")} note={tf("byYearNote")}>
              <Bars bars={view.yearBars} column={tf("year")} t={t} />
            </Card>
          ),
          view.decades && <DecadesCard key="decades" found={view.decades} t={t} />,
        ]}
        figures={view.figures}
      />
      <FocusCards>
        {view.artistSongs && (
          <Card title={tf("songs")}>
            <SongEntries found={view.artistSongs} value={view.songPlays} opens={view.songOpens} />
          </Card>
        )}
        {view.lasting && <EvergreensCard songs={view.lasting} plays={view.playCount} t={t} />}
        {view.streaks && <StreaksCard found={view.streaks} t={t} />}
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
        {view.before && (
          <Card title={tf("before")}>
            <SongEntries found={view.before} value={view.times} opens={view.beforeOpens} />
          </Card>
        )}
        {view.after && (
          <Card title={tf("after")}>
            <SongEntries found={view.after} value={view.times} opens={view.afterOpens} />
          </Card>
        )}
        {view.alongside && (
          <Card title={tf("alongside")} note={tf("alongsideNote")}>
            <SongEntries
              found={view.alongside}
              value={view.inEpisodes}
              opens={view.alongsideOpens}
            />
          </Card>
        )}
      </FocusCards>
    </FocusSection>
  );
}
