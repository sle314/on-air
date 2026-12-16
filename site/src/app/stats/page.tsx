import type { Metadata } from "next";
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
} from "@/components/country-filter";
import { Highlights } from "@/components/highlights";
import { OverviewList, OverviewListLoading } from "@/components/overview-list";
import { SectionHeading } from "@/components/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listShows } from "@/db/queries/shows";
import {
  artistStats,
  playedTogether,
  type ScopeEpisode,
  scopeEpisodes,
  songStats,
} from "@/db/queries/stats";
import { airDate } from "@/i18n/format";
import { artistRow, songRow } from "@/lib/rows";
import { parseStatsQuery, type StatsQuery, statsHref } from "@/lib/stats-query";
import {
  ARTIST_TABLE,
  countriesIn,
  keptByCountry,
  type SearchParams,
  SONG_TABLE,
} from "@/lib/table";

interface Props {
  searchParams: Promise<SearchParams>;
}

/** Pairs asked for, more than shown, as the country filter may drop some. */
const PAIRS_ASKED = 50;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stats");
  return { title: t("title") };
}

export default async function StatsPage({ searchParams }: Props) {
  const t = await getTranslations("stats");
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("intro")}</p>
      </div>
      <Suspense fallback={<OverviewListLoading />}>
        <StatsView searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StatsView({ searchParams }: Props) {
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
    playedTogether(counted, PAIRS_ASKED),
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
      <Form action="/stats" className="space-y-3">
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
            href={statsHref({ ...query, countries: [], except: false })}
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
              href={statsHref({ ...query, episodes: null })}
              className="underline hover:text-foreground"
            >
              {t("stats.clearPicks")}
            </Link>
          </>
        )}
      </p>

      {songs.length > 0 && (
        <Highlights
          songs={keptByCountry(songs, query, SONG_TABLE)}
          artists={keptByCountry(artists, query, ARTIST_TABLE)}
          together={together}
          episodes={countedEpisodes}
        />
      )}

      {songs.length === 0 ? (
        <p className="text-muted-foreground">{t("stats.noSongs")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          <section>
            <SectionHeading>{t("show.topSongs")}</SectionHeading>
            <OverviewList
              searchParams={searchParams}
              param="songs"
              base="/stats"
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
              base="/stats"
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
  query,
  episodes,
  summary,
  apply,
  showName,
}: {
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
      <Form action="/stats" className="mt-4 space-y-4">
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
