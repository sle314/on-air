import { ChevronDown } from "lucide-react";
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
import { airDate, anyOfList } from "@/i18n/format";
import { OverviewList, OverviewListLoading } from "@/list/overview-list";
import { artistRow, songRow } from "@/list/rows";
import {
  ARTIST_TABLE,
  countriesIn,
  keptByCountry,
  type SearchParams,
  SONG_TABLE,
} from "@/list/table";
import { ChoiceList } from "@/shared/choice-list";
import { Dropdown } from "@/shared/dropdown";
import { FilterBar } from "@/shared/filter-bar";
import { SectionHeading } from "@/shared/section-heading";
import { TabLinks } from "@/shared/tab-links";
import { buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { listShows } from "@/show/queries";
import { type AiredIn, airedIn } from "@/stats/aired-in";
import { findPicked } from "@/stats/focus";
import { FocusField, FocusHighlights } from "@/stats/focus-section";
import { Highlights } from "@/stats/highlights-section";
import {
  artistStats,
  episodeLinks,
  playedTogether,
  type ScopeEpisode,
  type ShowArtist,
  type ShowSong,
  type SongPair,
  type StatsScope,
  scopeEpisodes,
  songStats,
} from "@/stats/queries";
import { artistsOfSongs, filtersSongs, genresOf, keptSongs } from "@/stats/song-filter";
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
  let query = parseStatsQuery(raw);
  const show = shows.find((known) => known.slug === query.show);
  if (!show) {
    return (
      <div className="space-y-6">
        <FilterBar
          action={STATS_PATHS[tab]}
          filters={
            <Field id="stats-show" label={t("stats.show")}>
              <ShowSelect shows={shows} picked={null} placeholder={t("stats.selectShow")} />
            </Field>
          }
        />
        <p className="text-muted-foreground">{t("stats.pickShow")}</p>
      </div>
    );
  }
  const range = { show: show.id, from: query.from ?? undefined, to: query.to ?? undefined };
  const inRange = await scopeEpisodes(range);
  // Picks left outside a range changed since are dropped, so what's counted and what the
  // picker says agree; with none left, the whole range counts.
  const inRangeIds = new Set(inRange.map((episode) => episode.id));
  const stillPicked = query.episodes?.filter((id) => inRangeIds.has(id)) ?? [];
  query = { ...query, episodes: stillPicked.length > 0 ? stillPicked : null };
  const counted = query.episodes ? { ...range, episodes: query.episodes } : range;
  const [scopeSongs, scopeArtists, together, links] = await Promise.all([
    songStats(counted),
    artistStats(counted),
    tab === "highlights" ? playedTogether(counted, PAIRS_ASKED) : [],
    tab === "highlights" ? episodeLinks(counted) : [],
  ]);
  const countedEpisodes = query.episodes?.length ?? inRange.length;
  const songs = keptSongs(scopeSongs, query);
  const artists = filtersSongs(query) ? artistsOfSongs(songs, scopeArtists) : scopeArtists;
  const rowOptions = {
    show: show.id,
    scope: {
      ...counted,
      genres: query.genres,
      releasedFrom: query.releasedFrom,
      releasedTo: query.releasedTo,
    },
  };
  const genresNamed = (picked: string[]) =>
    picked.length <= 2 ? anyOfList(picked) : t("stats.genresPicked", { count: picked.length });
  const countries = namedCountries(
    [...countriesIn(songs, SONG_TABLE), ...countriesIn(artists, ARTIST_TABLE), ...query.countries],
    tc,
  );
  return (
    <div className="space-y-8">
      <FilterBar
        action={STATS_PATHS[tab]}
        className="space-y-3"
        filters={
          <div className="flex flex-wrap items-end gap-3">
            {/* The picked artist and song live outside this form, so they ride along here. */}
            {tab === "highlights" && query.artist && (
              <input type="hidden" name="artist" value={query.artist} />
            )}
            {tab === "highlights" && query.song && (
              <input type="hidden" name="song" value={query.song} />
            )}
            <Field id="stats-show" label={t("stats.show")}>
              <ShowSelect shows={shows} picked={show.slug} placeholder={t("stats.selectShow")} />
            </Field>
            <Field id="stats-from" label={t("stats.from")}>
              <Input
                id="stats-from"
                type="date"
                name="from"
                key={query.from}
                defaultValue={query.from ?? ""}
                className="w-36"
              />
            </Field>
            <Field id="stats-to" label={t("stats.to")}>
              <Input
                id="stats-to"
                type="date"
                name="to"
                key={query.to}
                defaultValue={query.to ?? ""}
                className="w-36"
              />
            </Field>
            {inRange.length > 0 && (
              <Field label={t("stats.episodes")}>
                <EpisodePicker
                  query={query}
                  episodes={inRange}
                  summary={
                    query.episodes
                      ? t("stats.pickedEpisodes", { count: query.episodes.length })
                      : t("stats.allEpisodes", { count: inRange.length })
                  }
                  showName={show.name}
                />
              </Field>
            )}
            {(countries.length > 0 || query.countries.length > 0) && (
              <Field label={t("stats.countries")}>
                <CountryPicker
                  query={query}
                  offered={countries}
                  clear={statsHref({ ...query, countries: [], except: false }, tab)}
                  t={tc}
                />
              </Field>
            )}
            <NamePicker
              label={t("stats.genres")}
              name="genre"
              options={genresOf(scopeSongs)}
              picked={query.genres}
              summary={(picked) =>
                picked.length === 0 ? t("stats.anyGenre") : genresNamed(picked)
              }
              search={t("stats.findGenre")}
              clear={{
                href: statsHref({ ...query, genres: [] }, tab),
                text: t("stats.clearGenres"),
              }}
            />
            <Field label={t("stats.released")}>
              <span className="flex gap-1.5">
                <YearInput
                  name="rfrom"
                  value={query.releasedFrom}
                  placeholder={t("stats.releasedFrom")}
                  label={t("stats.releasedFromLabel")}
                />
                <YearInput
                  name="rto"
                  value={query.releasedTo}
                  placeholder={t("stats.releasedTo")}
                  label={t("stats.releasedToLabel")}
                />
              </span>
            </Field>
          </div>
        }
      >
        <div className="space-y-8">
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
              artistSongs={songs}
              artists={keptByCountry(artists, query, ARTIST_TABLE)}
              together={together}
              episodes={countedEpisodes}
              aired={airedIn(links, inRange)}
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
          )}{" "}
        </div>
      </FilterBar>
    </div>
  );
}

/** The highlights of every song counted, or of one artist or song once picked. */
function HighlightsTab({
  query,
  scope,
  songs,
  artistSongs,
  artists,
  together,
  episodes,
  aired,
}: {
  query: StatsQuery;
  scope: StatsScope;
  songs: ShowSong[];
  /** The songs artists are counted from: a country filter keeps artists by their own
   * country, so their songs from elsewhere still count for them. */
  artistSongs: ShowSong[];
  artists: ShowArtist[];
  together: SongPair[];
  episodes: number;
  aired: AiredIn;
}) {
  const picked = findPicked(query.artist, query.song, artistSongs, artists);
  const { focus } = picked;
  return (
    <div className="space-y-6">
      <FocusField query={query} songs={songs} artists={artists} picked={picked} />
      {focus ? (
        <FocusHighlights focus={focus} scope={scope} songs={artistSongs} aired={aired} />
      ) : (
        <Highlights
          songs={songs}
          artistSongs={artistSongs}
          artists={artists}
          together={together}
          episodes={episodes}
          aired={aired}
        />
      )}
    </div>
  );
}

/** Tick-box choices in a dropdown, applied as it closes. */
function NamePicker({
  label,
  name,
  options,
  picked,
  summary,
  search,
  clear,
}: {
  label: string;
  name: string;
  options: string[];
  picked: string[];
  summary: (picked: string[]) => string;
  search: string;
  clear: { href: string; text: string };
}) {
  if (options.length === 0 && picked.length === 0) return null;
  // Ticked ones first, so they can be seen and unticked without searching a long list.
  const offered = [...picked, ...options.filter((option) => !picked.includes(option))];
  return (
    <Field label={label}>
      <Dropdown summary={summary(picked)}>
        <ChoiceList name={name} options={offered} picked={picked} search={search} />
        {picked.length > 0 && (
          <Link
            href={clear.href}
            className={buttonVariants({ variant: "ghost", size: "sm", className: "mt-2" })}
          >
            {clear.text}
          </Link>
        )}
      </Dropdown>
    </Field>
  );
}

/** A year typed in full, applied once it has four digits or is emptied. */
function YearInput({
  name,
  value,
  placeholder,
  label,
}: {
  name: string;
  value: number | null;
  placeholder: string;
  label: string;
}) {
  return (
    <Input
      key={value}
      type="number"
      name={name}
      inputMode="numeric"
      min={1000}
      max={9999}
      defaultValue={value ?? ""}
      placeholder={placeholder}
      aria-label={label}
      className="w-20"
    />
  );
}

/** The show to count, its arrow drawn like the dropdowns' beside it. */
function ShowSelect({
  shows,
  picked,
  placeholder,
}: {
  shows: { id: number; slug: string; name: string }[];
  picked: string | null;
  placeholder: string;
}) {
  return (
    <div className="relative">
      {/* Keyed by the show, so Back to another show resets what it says. */}
      <select
        key={picked}
        id="stats-show"
        name="show"
        required
        defaultValue={picked ?? ""}
        className="h-8 max-w-72 appearance-none truncate rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-sm"
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {shows.map((known) => (
          <option key={known.id} value={known.slug}>
            {known.name}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

/** A filter with its name above it; without `id` the name is plain text, for a dropdown that
 * names what it holds on its own button. */
function Field({ id, label, children }: { id?: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      {id ? (
        <label htmlFor={id} className="text-muted-foreground">
          {label}
        </label>
      ) : (
        <span className="text-muted-foreground">{label}</span>
      )}
      {children}
    </div>
  );
}

function CountryPicker({
  query,
  offered,
  clear,
  t,
}: {
  query: StatsQuery;
  offered: Country[];
  /** The page without a country filter. */
  clear: string;
  t: CountryText;
}) {
  return (
    <Dropdown summary={countrySummary(query, t)}>
      <CountryFields offered={offered} filter={query} t={t} />
      <ClearCountries href={clear} filter={query} t={t} />
    </Dropdown>
  );
}

/** Checkboxes for picking episodes in the range, inside the filters' form. */
function EpisodePicker({
  query,
  episodes,
  summary,
  showName,
}: {
  query: StatsQuery;
  episodes: ScopeEpisode[];
  summary: string;
  /** The show the range is kept to, whose name the episodes needn't repeat. */
  showName?: string;
}) {
  const picked = new Set(query.episodes);
  return (
    <Dropdown summary={summary} align="end">
      <ul className="space-y-1">
        {episodes.map((episode) => (
          <li key={episode.id}>
            <label className="flex items-baseline gap-2 text-sm">
              <input
                key={String(picked.has(episode.id))}
                type="checkbox"
                name="e"
                value={episode.id}
                defaultChecked={picked.has(episode.id)}
                className="accent-primary"
              />
              <span className="shrink-0 tabular-nums">{airDate(episode.airDate)}</span>
              <span className="truncate text-muted-foreground">
                {showName ? episode.title : `${episode.showName ?? ""} · ${episode.title}`}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Dropdown>
  );
}
