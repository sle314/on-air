import { type SQL, sql } from "drizzle-orm";
import type { ArtistPhoto } from "@/artist/queries";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import type { StatsScope } from "@/db/scope";
import {
  airDate,
  airingsPerRecording,
  artistsOf,
  COUNTRIES,
  type CreditedArtist,
  FIRST_RELEASED,
  inList,
  inScope,
  JOIN_DISPLAY_COPY,
  joinSong,
  SONG_COLUMNS,
  SONG_GROUP_BY,
  SONG_PHOTO,
  SONG_SLUG,
  type SongSummary,
  type SongWithOptionalPlays,
} from "@/db/sql";
import {
  type EpisodeWithShow,
  SHOW_COLUMNS,
  SUMMARY_COLUMNS,
  WITH_RUN,
  WITH_SHOW,
} from "@/episode/queries";

export interface Song {
  recording: string;
  trackId: number;
  slug: string;
  title: string;
  artist: string;
  album: string | null;
  coverUrl: string | null;
  /** The artist's photo shown instead when there is no cover. */
  photo: ArtistPhoto | null;
  songKey: string;
  countries: string[];
  /** The earliest known release of any copy: "1985", "1985-05" or "1985-05-12". */
  firstReleased: string | null;
  /** The country that earliest release came out in, when known. */
  firstReleasedIn: string | null;
}

/** Whether a song has a page: once it aired or a band played it live. `anyRecording` is an
 * uncorrelated `any(array(…))`, as Postgres builds every airing when the view is joined on a
 * column. */
const hasPage = (anyRecording: SQL) => sql`(
    exists (select from radio_plays a where a.recording = ${anyRecording})
    or exists (select from live_plays p where p.recording = ${anyRecording})
)`;

/** The song a track belongs to, shown as its recording's display copy: any copy's id finds it.
 * A song has a page once it has aired or been played live. */
export async function getSong(trackId: number): Promise<Song | undefined> {
  "use cache";
  cacheLoadedData();
  const [song] = await rows<Song>(sql`
    select
        r.recording, r.track_id::int as "trackId", ${SONG_SLUG}, r.title, r.artist, r.album,
        r.cover_url as "coverUrl", ${SONG_PHOTO}, display.song_key as "songKey", ${COUNTRIES},
        ${FIRST_RELEASED}, (
            select released.first_released_in from tracks released
            where released.recording = r.recording and released.first_released is not null
            order by released.first_released, released.id
            limit 1
        ) as "firstReleasedIn"
    from tracks copy
    ${joinSong(sql`copy.recording`)}
    where copy.id = ${trackId}
      and ${hasPage(sql`any(array(select c.recording from tracks c where c.id = ${trackId}))`)}`);
  return song;
}

/** The display copy of the song with this address, as `getSong` takes it. */
export async function songBySlug(slug: string): Promise<number | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<{ trackId: number }>(sql`
    select r.track_id::int as "trackId" from recording_slugs s
    join recordings r on r.recording = s.recording
    where s.slug = ${slug}`);
  return found?.trackId;
}

/** The addresses of the songs that have aired; the rest, known only from concerts, stay out of
 * the sitemap. */
export async function airedSongSlugs(): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const songs = await rows<{ slug: string }>(sql`
    select s.slug from recording_slugs s
    where exists (select from radio_plays a where a.recording = s.recording)`);
  return songs.map((song) => song.slug);
}

/** The addresses of every song with a page: aired on the radio or played live. */
export async function songSlugs(): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const songs = await rows<{ slug: string }>(sql`
    select s.slug from recording_slugs s
    where exists (select from radio_plays a where a.recording = s.recording)
      or exists (select from live_plays p where p.recording = s.recording)`);
  return songs.map((song) => song.slug);
}

/** The addresses of the `limit` most aired songs, ties in address order. */
export async function mostAiredSongSlugs(limit: number): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const songs = await rows<{ slug: string }>(sql`
    with ${airingsPerRecording}
    select s.slug from recording_slugs s
    join airings_per_recording a on a.recording = s.recording
    order by a.airings desc, s.slug
    limit ${limit}`);
  return songs.map((song) => song.slug);
}

/** The songs with a page that have these addresses, in no order. Not cached: each visitor asks
 * for their own few. */
export async function songsBySlugs(slugs: readonly string[]): Promise<SongWithOptionalPlays[]> {
  const found = await rows<
    SongSummary & { plays: number; lastAired: string | null; lastPlayed: string | null }
  >(sql`
    select
        ${SONG_COLUMNS},
        count(e.id)::int as plays,
        max(${airDate("e")})::text as "lastAired",
        (
            select max(le.aired_on)::text from live_plays p
            join events le on le.id = p.event_id
            where p.recording = r.recording
        ) as "lastPlayed"
    from recording_slugs s
    ${joinSong(sql`s.recording`)}
    -- The uncorrelated filter keeps Postgres from building every airing of the view.
    left join radio_plays a on a.recording = r.recording and a.recording = any(array(
        select named.recording from recording_slugs named where ${inList(sql`named.slug`, slugs)}
    ))
    left join radio_events e on e.id = a.event_id
    where ${inList(sql`s.slug`, slugs)}
    group by ${SONG_GROUP_BY}
    having count(e.id) > 0 or exists (select from live_plays p where p.recording = r.recording)`);
  return found.map(({ plays, lastAired, lastPlayed, ...song }) => ({
    ...song,
    ...(plays === 0 || lastAired === null ? {} : { plays, lastAired }),
    ...(lastPlayed === null ? {} : { lastPlayed }),
  }));
}

export async function songArtists(recording: string): Promise<CreditedArtist[]> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<{ artists: CreditedArtist[] }>(
    sql`select ${artistsOf(sql`${recording}`)} as artists`,
  );
  return found?.artists ?? [];
}

export interface SongEpisode extends EpisodeWithShow {
  plays: number;
  firstS: number;
}

/** The episodes of `scope` a recording aired in, newest first, with how often it aired in
 * each. */
export async function songEpisodes(
  recording: string,
  scope: StatsScope = {},
): Promise<SongEpisode[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongEpisode>(sql`
    select ${SUMMARY_COLUMNS}, p.plays, p."firstS", ${SHOW_COLUMNS}
    ${WITH_RUN}
    join (
        select a.event_id, count(*)::int as plays, min(a.start_s) as "firstS"
        from radio_plays a
        where a.recording = ${recording}
        group by a.event_id
    ) p on p.event_id = e.id
    ${WITH_SHOW}
    where ${inScope(scope)}
    order by "airDate" desc, e.id desc`);
}

export interface SongVersion extends SongSummary {
  plays: number;
}

/** Other aired recordings with this one's version key: the same lead artist and title once
 * version words such as "(Live)" or " - 2011 Remaster" are dropped. Each stays a song of its
 * own. A recording takes the lowest key among its copies, so a group doesn't change when a
 * copy gains a cover and every song of a group lists the same set. */
export async function songVersions(recording: string): Promise<SongVersion[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongVersion>(sql`
    with mine as (
        select min(version_key) as version_key
        from tracks where recording = ${recording} and version_key <> ''
    ),
    others as (
        select copy.recording
        from tracks shared
        join mine on mine.version_key = shared.version_key
        join tracks copy on copy.recording = shared.recording and copy.version_key <> ''
        where shared.recording <> ${recording}
        group by copy.recording
        having min(copy.version_key) = min(mine.version_key)
    )
    select ${SONG_COLUMNS}, heard.plays
    from others o
    cross join lateral (
        select recording, track_id, title, artist, cover_url
        from recordings where recording = o.recording
    ) r
    ${JOIN_DISPLAY_COPY}
    cross join lateral (
        select count(*)::int as plays from radio_plays where recording = o.recording
    ) heard
    where heard.plays > 0
    order by heard.plays desc, r.title, r.track_id`);
}
