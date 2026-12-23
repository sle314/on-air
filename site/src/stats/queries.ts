import { type SQL, sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import type { StatsScope } from "@/db/scope";
import {
  ARTIST_COUNTRIES,
  ARTIST_IMAGE,
  type ArtistSummary,
  airDate,
  COUNTRIES,
  creditedArtists,
  FIRST_RELEASED,
  inList,
  inScope,
  SONG_COLUMNS,
  type SongSummary,
} from "@/db/sql";
import { type EpisodeSummary, SUMMARY_COLUMNS, WITH_RUN } from "@/episode/queries";

export type { StatsScope };

export interface SongStat extends SongSummary {
  recording: string;
  /** ISO codes of the countries it comes from, former states such as "YU" last. */
  countries: string[];
  plays: number;
  episodes: number;
  firstAired: string;
  lastAired: string;
  /** The earliest known release: "1985", "1985-05" or "1985-05-12". */
  firstReleased: string | null;
  genre: string | null;
  label: string | null;
}

export interface ArtistStat extends ArtistSummary {
  /** ISO codes of the countries it belongs to, former states such as "YU" last. */
  countries: string[];
  lastAired: string;
}

/** The events a scope counts: its series' radio episodes once analysed, or its concerts
 * with a known song; without a series, every counted radio episode. */
const countedIn = (scope: StatsScope) => sql`
    select e.id from events e
    where e.id in (
        select c.id from counted_events c
        where ${scope.series === undefined ? sql`c.kind = 'radio'` : sql`true`}
    ) and ${inScope(scope)}`;

/** Keeps the plays `a`, radio and live, to a scope's events; `a.ord` orders an event's plays
 * either way. A join on the event can't reach inside the view, which would then be built for
 * every play in the database; this filter can. */
const airingsIn = (scope: StatsScope) => sql`a.event_id = any(array(${countedIn(scope)}))`;

/** Each play `a` with its event `e`, for the event's columns. */
const WITH_EPISODE = sql`from plays a join events e on e.id = a.event_id`;

/** Each song once per episode of the scope it aired in. */
const airedOnce = (scope: StatsScope) => sql`aired as (
    select distinct a.event_id, a.recording
    from plays a
    where ${airingsIn(scope)}
)`;

// Every row of a scope at once, cached per scope, so sorting, filtering and paging never
// query again.

/** Every song aired in a scope, with its plays, episodes and last airing there. */
export async function songStats(scope: StatsScope): Promise<SongStat[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongStat>(sql`
    select
        r.recording,
        ${SONG_COLUMNS},
        ${COUNTRIES},
        ${FIRST_RELEASED},
        display.genre,
        display.label,
        count(*)::int as plays,
        count(distinct a.event_id)::int as episodes,
        min(${airDate("e")})::text as "firstAired",
        max(${airDate("e")})::text as "lastAired"
    ${WITH_EPISODE}
    join recordings r on r.recording = a.recording
    join tracks display on display.id = r.track_id
    where ${airingsIn(scope)}
    group by r.recording, r.track_id, r.title, r.artist, r.cover_url, display.id`);
}

/** Every artist credited in a scope, with their plays, songs and last airing there. */
export async function artistStats(scope: StatsScope): Promise<ArtistStat[]> {
  "use cache";
  cacheLoadedData();
  return rows<ArtistStat>(sql`
    with ${creditedArtists}
    select
        ar.id::int, ar.name, ar.name_key as "nameKey", ar.slug, ${ARTIST_COUNTRIES}, ${ARTIST_IMAGE},
        count(*)::int as plays,
        count(distinct a.recording)::int as songs,
        max(${airDate("e")})::text as "lastAired"
    ${WITH_EPISODE}
    join credited c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where ${airingsIn(scope)}
    group by ar.id`);
}

export type ScopeEpisode = EpisodeSummary;

/** The analysed episodes in a scope, newest first: what its stats count. */
export async function scopeEpisodes(scope: StatsScope): Promise<ScopeEpisode[]> {
  "use cache";
  cacheLoadedData();
  return rows<ScopeEpisode>(sql`
    select ${SUMMARY_COLUMNS}
    ${WITH_RUN}
    where r.episode_id is not null and ${inScope(scope)}
    order by "airDate" desc, e.id desc`);
}

/** One song in one episode of a scope, and how often it aired there. */
export interface EpisodeLink {
  recording: string;
  episode: number;
  plays: number;
}

/** Which episodes of a scope every song aired in, to list behind a count of plays. */
export async function episodeLinks(scope: StatsScope): Promise<EpisodeLink[]> {
  "use cache";
  cacheLoadedData();
  return rows<EpisodeLink>(sql`
    select a.recording, a.event_id::int as episode, count(*)::int as plays
    from plays a
    where ${airingsIn(scope)}
    group by a.recording, a.event_id`);
}

/** Two songs aired in the same episodes, and in how many. */
export interface SongPair {
  first: string;
  second: string;
  episodes: number;
}

/** Pairs of songs aired together in more than one episode of a scope, most often first, of
 * the `among` recordings only when given, so a filter is applied before the limit. */
export async function playedTogether(
  scope: StatsScope,
  among: string[] | null,
  limit: number,
): Promise<SongPair[]> {
  "use cache";
  cacheLoadedData();
  const kept = among === null ? sql`true` : inList(sql`a.recording`, among);
  return rows<SongPair>(sql`
    with ${airedOnce(scope)}, kept as (select * from aired a where ${kept})
    select x.recording as first, y.recording as second, count(*)::int as episodes
    from kept x
    join kept y on y.event_id = x.event_id and y.recording > x.recording
    group by x.recording, y.recording
    having count(*) > 1
    order by episodes desc, first, second
    limit ${limit}`);
}

/** One song aired straight after another, and in how many episodes. */
export interface SongTurn {
  first: string;
  second: string;
  episodes: number;
}

/** Songs aired one straight after the other in more than one episode of a scope, in the most
 * episodes first, of
 * the `among` recordings only when given. The order is the episode's own, so a filter never
 * makes two songs neighbours that had another between them. */
export async function airedInTurn(
  scope: StatsScope,
  among: string[] | null,
  limit: number,
): Promise<SongTurn[]> {
  "use cache";
  cacheLoadedData();
  const kept =
    among === null
      ? sql`true`
      : sql`${inList(sql`recording`, among)} and ${inList(sql`next`, among)}`;
  return rows<SongTurn>(sql`
    with ordered as (
        select
            a.recording,
            a.event_id,
            lead(a.recording) over (
                partition by a.event_id order by a.ord, a.recording
            ) as next
        from plays a
        where ${airingsIn(scope)}
    )
    select recording as first, next as second, count(distinct event_id)::int as episodes
    from ordered
    where next is not null and next <> recording and ${kept}
    group by recording, next
    having count(distinct event_id) > 1
    order by episodes desc, first, second
    limit ${limit}`);
}

/** A song aired near the chosen ones, and in how many episodes, or how many times. */
export interface SongCount {
  recording: string;
  count: number;
}

/** Other songs aired in at least two of the episodes `recordings` aired in, by how many, of
 * the `among` recordings only when given; one shared episode says nothing, as every song of a
 * long episode would share it. */
export async function airedAlongside(
  scope: StatsScope,
  recordings: string[],
  among: string[] | null,
  limit: number,
): Promise<SongCount[]> {
  "use cache";
  cacheLoadedData();
  const kept = among === null ? sql`true` : inList(sql`recording`, among);
  return rows<SongCount>(sql`
    with ${airedOnce(scope)}
    select recording, count(*)::int as count
    from aired
    where event_id in (
        select event_id from aired where ${inList(sql`recording`, recordings)}
    )
      and not ${inList(sql`recording`, recordings)}
      and ${kept}
    group by recording
    having count(*) >= 2
    order by count desc, recording
    limit ${limit}`);
}

export interface YearCount {
  year: number;
  count: number;
}

/** How often `recordings` aired in each year of the scope, oldest first. */
export async function airingsByYear(scope: StatsScope, recordings: string[]): Promise<YearCount[]> {
  "use cache";
  cacheLoadedData();
  return rows<YearCount>(sql`
    select extract(year from ${airDate("e")})::int as year, count(*)::int as count
    ${WITH_EPISODE}
    where ${airingsIn(scope)} and ${inList(sql`a.recording`, recordings)}
    group by 1
    order by 1`);
}

export interface Neighbours {
  before: SongCount[];
  after: SongCount[];
}

/** The songs aired right before and right after `recording`, most often first, of the
 * `among` recordings only when given. The order is the episode's own, so a filter never makes
 * a song a neighbour that had another between them. */
export async function neighbours(
  scope: StatsScope,
  recording: string,
  among: string[] | null,
  limit: number,
): Promise<Neighbours> {
  "use cache";
  cacheLoadedData();
  const kept = (side: SQL) => (among === null ? sql`true` : inList(side, among));
  const found = await rows<SongCount & { side: "before" | "after" }>(sql`
    with ordered as (
        select
            a.recording,
            lag(a.recording) over running as before,
            lead(a.recording) over running as after
        from plays a
        where a.event_id = any(array(
            ${countedIn(scope)}
              and e.id in (select event_id from plays where recording = ${recording})
        ))
        window running as (partition by a.event_id order by a.ord, a.recording)
    ), counted as (
        select 'before' as side, before as recording, count(*)::int as count
        -- A song aired twice in a row would otherwise be its own neighbour.
        from ordered
        where recording = ${recording} and before <> ${recording} and ${kept(sql`before`)}
        group by before
        union all
        select 'after', after, count(*)::int
        from ordered
        where recording = ${recording} and after <> ${recording} and ${kept(sql`after`)}
        group by after
    )
    select side, recording, count
    from (
        select *, row_number() over (partition by side order by count desc, recording) as place
        from counted
    ) ranked
    where place <= ${limit}
    order by count desc, recording`);
  const side = (name: "before" | "after") =>
    found
      .filter((row) => row.side === name)
      .map(({ recording: r, count }) => ({ recording: r, count }));
  return { before: side("before"), after: side("after") };
}

/** How many episodes of a scope a song opened and closed. */
export interface SongEnds {
  recording: string;
  opened: number;
  closed: number;
}

/** The songs that opened or closed an episode of a scope, by the order they were played in. */
export async function episodeEnds(scope: StatsScope): Promise<SongEnds[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongEnds>(sql`
    with ordered as (
        select
            a.recording,
            row_number() over (
                partition by a.event_id order by a.ord, a.recording
            ) as from_start,
            row_number() over (
                partition by a.event_id order by a.ord desc, a.recording desc
            ) as from_end
        from plays a
        where ${airingsIn(scope)}
    )
    select
        recording,
        count(*) filter (where from_start = 1)::int as opened,
        count(*) filter (where from_end = 1)::int as closed
    from ordered
    where from_start = 1 or from_end = 1
    group by recording
    order by recording`);
}

/** The episodes of a scope that `recording` opened or closed, as `episodeEnds` counts them. */
export async function endedEpisodes(
  scope: StatsScope,
  recording: string,
  side: "opened" | "closed",
): Promise<number[]> {
  "use cache";
  cacheLoadedData();
  const order = side === "opened" ? sql`a.ord, a.recording` : sql`a.ord desc, a.recording desc`;
  const found = await rows<{ episode: number }>(sql`
    with ordered as (
        select
            a.recording,
            a.event_id,
            row_number() over (partition by a.event_id order by ${order}) as place
        from plays a
        where ${airingsIn(scope)}
    )
    select event_id::int as episode
    from ordered
    where place = 1 and recording = ${recording}
    order by event_id`);
  return found.map(({ episode }) => episode);
}

/** An episode, and how many times in it one song aired straight before another. */
export interface EpisodeTurns {
  episode: number;
  count: number;
}

/** The episodes of a scope where `first` aired straight before `second`, as `airedInTurn`
 * and `neighbours` count them. */
export async function turnEpisodes(
  scope: StatsScope,
  first: string,
  second: string,
): Promise<EpisodeTurns[]> {
  "use cache";
  cacheLoadedData();
  return rows<EpisodeTurns>(sql`
    with ordered as (
        select
            a.recording,
            a.event_id,
            lead(a.recording) over (
                partition by a.event_id order by a.ord, a.recording
            ) as next
        from plays a
        where ${airingsIn(scope)}
    )
    select event_id::int as episode, count(*)::int as count
    from ordered
    where recording = ${first} and next = ${second}
    group by event_id
    order by event_id`);
}
