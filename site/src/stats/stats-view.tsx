import Form from "next/form";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import {
  ClearCountries,
  type Country,
  CountryFields,
  type CountryText,
  countrySummary,
  namedCountries,
} from "@/countries/country-filter";
import { airDate } from "@/i18n/format";
import { OverviewList, OverviewListLoading } from "@/list/overview-list";
import { artistRow, songRow } from "@/list/rows";
import {
  ARTIST_TABLE,
  countriesIn,
  keptByCountry,
  type SearchParams,
  SONG_TABLE,
} from "@/list/table";
import { SectionHeading } from "@/shared/section-heading";
import { TabLinks } from "@/shared/tab-links";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { listShows } from "@/show/queries";
import { findFocus } from "@/stats/focus";
import { FocusHighlights, FocusPicker } from "@/stats/focus-section";
import { Highlights } from "@/stats/highlights-section";
import {
  artistStats,
  playedTogether,
  type ScopeEpisode,
  type ShowArtist,
  type ShowSong,
  type SongPair,
  type StatsScope,
  scopeEpisodes,
  songStats,
} from "@/stats/queries";
import {
  parseStatsQuery,
  STATS_PATHS,
  STATS_TABS,
  type StatsQuery,
  type StatsTab,
  statsHref,
} from "@/stats/stats-query";

interface Props {
  searchParams: Promise<SearchParams>;
  tab: StatsTab;
}

/** Pairs asked for, more than any list shows, as the country filter may drop some. */
const PAIRS_ASKED = 200;

/** The stats page's own heading, with its tabs' content below once the filters are read. */
export function StatsPage({ searchParams, tab }: Props) {
  return (
    <div className="space-y-8">
      <StatsHeading />
      <Suspense fallback={<OverviewListLoading />}>
        <StatsView searchParams={searchParams} tab={tab} />
      </Suspense>
    </div>
  );
}

async function StatsHeading() {
  const t = await getTranslations("stats");
  return (
    <div className="space-y-2">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="max-w-prose text-muted-foreground">{t("intro")}</p>
    </div>
  );
}

export async function StatsView({ searchParams, tab }: Props) {
  const [t, tc, raw, shows] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    searchParams,
    listShows(),
  ]);
  const query = parseStatsQuery(raw);
  const show = shows.find((known) => known.slug === query.show);
  const range = { show: show?.id, from: query.from ?? undefined, to: query.to ?? undefined };
  const counted = query.episodes ? { ...range, episodes: query.episodes } : range;
  const [inRange, songs, artists, together] = await Promise.all([
    scopeEpisodes(range),
    songStats(counted),
    artistStats(counted),
    tab === "highlights" ? playedTogether(counted, PAIRS_ASKED) : [],
  ]);
  const countedEpisodes = query.episodes
    ? inRange.filter((episode) => query.episodes?.includes(episode.id)).length
    : inRange.length;
  const rowOptions = { show: show?.id };
  const countries = namedCountries(
    [...countriesIn(songs, SONG_TABLE), ...countriesIn(artists, ARTIST_TABLE)],
    tc,
  );
  return (
    <div className="space-y-8">
      <Form action={STATS_PATHS[tab]} className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field id="stats-show" label={t("stats.show")}>
            <select
              id="stats-show"
              name="show"
              defaultValue={show?.slug ?? ""}
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            >
              <option value="">{t("stats.allShows")}</option>
              {shows.map((known) => (
                <option key={known.id} value={known.slug}>
                  {known.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="stats-from" label={t("stats.from")}>
            <Input
              id="stats-from"
              type="date"
              name="from"
              defaultValue={query.from ?? ""}
              className="w-40"
            />
          </Field>
          <Field id="stats-to" label={t("stats.to")}>
            <Input
              id="stats-to"
              type="date"
              name="to"
              defaultValue={query.to ?? ""}
              className="w-40"
            />
          </Field>
        </div>
        {(countries.length > 0 || query.countries.length > 0) && (
          <CountryPicker query={query} offered={countries} t={tc} />
        )}
        <div className="flex gap-2">
          <Button type="submit">{t("stats.apply")}</Button>
          <ClearCountries
            href={statsHref({ ...query, countries: [], except: false }, tab)}
            filter={query}
            t={tc}
          />
        </div>
      </Form>

      <p className="text-sm text-muted-foreground">
        {query.episodes
          ? t("stats.picked", { count: countedEpisodes })
          : t("stats.counted", { count: countedEpisodes })}
        {query.episodes && (
          <>
            {" · "}
            <Link
              href={statsHref({ ...query, episodes: null }, tab)}
              className="underline hover:text-foreground"
            >
              {t("stats.clearPicks")}
            </Link>
          </>
        )}
      </p>

      <TabLinks
        label={t("stats.tabs")}
        tabs={STATS_TABS.map((each) => ({
          href: statsHref(query, each),
          text: t(`stats.tab.${each}`),
          current: each === tab,
        }))}
      />

      {songs.length === 0 ? (
        <p className="text-muted-foreground">{t("stats.noSongs")}</p>
      ) : tab === "highlights" ? (
        <HighlightsTab
          query={query}
          scope={counted}
          songs={keptByCountry(songs, query, SONG_TABLE)}
          artists={keptByCountry(artists, query, ARTIST_TABLE)}
          together={together}
          episodes={countedEpisodes}
        />
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          <section>
            <SectionHeading>{t("show.topSongs")}</SectionHeading>
            <OverviewList
              searchParams={searchParams}
              param="songs"
              base={STATS_PATHS.played}
              rows={songs}
              spec={SONG_TABLE}
              toRow={(song) => songRow(song, t, rowOptions)}
              label={t("table.pagesOf", { list: t("show.topSongs") })}
            />
          </section>
          <section>
            <SectionHeading>{t("show.topArtists")}</SectionHeading>
            <OverviewList
              searchParams={searchParams}
              param="artists"
              base={STATS_PATHS.played}
              rows={artists}
              spec={ARTIST_TABLE}
              toRow={(artist) => artistRow(artist, t, rowOptions)}
              label={t("table.pagesOf", { list: t("show.topArtists") })}
            />
          </section>
        </div>
      )}

      {inRange.length > 0 && (
        <EpisodePicker
          action={STATS_PATHS[tab]}
          query={query}
          episodes={inRange}
          summary={t("stats.pick", { count: inRange.length })}
          apply={t("stats.pickApply")}
          showName={show?.name}
        />
      )}
    </div>
  );
}

/** The highlights of every song counted, or of one artist or song once picked. */
function HighlightsTab({
  query,
  scope,
  songs,
  artists,
  together,
  episodes,
}: {
  query: StatsQuery;
  scope: StatsScope;
  songs: ShowSong[];
  artists: ShowArtist[];
  together: SongPair[];
  episodes: number;
}) {
  const focus = findFocus(query.focus, songs, artists);
  return (
    <div className="space-y-6">
      <FocusPicker
        query={query}
        songs={songs}
        artists={artists}
        notFound={focus === null && query.focus !== null}
      />
      {focus ? (
        <FocusHighlights focus={focus} scope={scope} songs={songs} />
      ) : (
        <Highlights songs={songs} artists={artists} together={together} episodes={episodes} />
      )}
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

function CountryPicker({
  query,
  offered,
  t,
}: {
  query: StatsQuery;
  offered: Country[];
  t: CountryText;
}) {
  return (
    <details className="rounded-lg border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">{countrySummary(query, t)}</summary>
      <div className="mt-3 pb-1">
        <CountryFields offered={offered} filter={query} t={t} />
      </div>
    </details>
  );
}

function EpisodePicker({
  action,
  query,
  episodes,
  summary,
  apply,
  showName,
}: {
  action: string;
  query: StatsQuery;
  episodes: ScopeEpisode[];
  summary: string;
  apply: string;
  /** The show the range is kept to, whose name the episodes needn't repeat. */
  showName?: string;
}) {
  const picked = new Set(query.episodes);
  return (
    <details open={query.episodes !== null} className="rounded-lg border p-4">
      <summary className="cursor-pointer font-medium">{summary}</summary>
      <Form action={action} className="mt-4 space-y-4">
        {query.show && <input type="hidden" name="show" value={query.show} />}
        {query.from && <input type="hidden" name="from" value={query.from} />}
        {query.to && <input type="hidden" name="to" value={query.to} />}
        {query.countries.map((code) => (
          <input key={code} type="hidden" name="country" value={code} />
        ))}
        {query.except && <input type="hidden" name="except" value="1" />}
        <ul className="max-h-96 space-y-1 overflow-y-auto">
          {episodes.map((episode) => (
            <li key={episode.id}>
              <label className="flex items-baseline gap-2 text-sm">
                <input
                  type="checkbox"
                  name="e"
                  value={episode.id}
                  defaultChecked={picked.has(episode.id)}
                />
                <span className="tabular-nums">{airDate(episode.airDate)}</span>
                <span className="text-muted-foreground">
                  {showName ? episode.title : `${episode.showName ?? ""} · ${episode.title}`}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <Button type="submit">{apply}</Button>
      </Form>
    </details>
  );
}
