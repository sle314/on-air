import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { type EpisodeSummary, SUMMARY_COLUMNS, WITH_RUN } from "./episodes";
import {
  artistsOf,
  COUNTRIES,
  type CreditedArtist,
  SONG_COLUMNS,
  SONG_SLUG,
  type SongSummary,
} from "./sql";

export interface Song {
  recording: string;
  trackId: number;
  slug: string;
  title: string;
  artist: string;
  album: string | null;
  coverUrl: string | null;
  songKey: string;
  countries: string[];
  /** The earliest known release of any copy: "1985", "1985-05" or "1985-05-12". */
  firstReleased: string | null;
}

/** The song a track belongs to, shown as its recording's display copy: any copy's id finds it.
 * Like artists, a song has a page only once it has aired. */
export async function getSong(trackId: number): Promise<Song | undefined> {
  "use cache";
  cacheLoadedData();
  const [song] = await rows<Song>(sql`
    select
        r.recording, r.track_id::int as "trackId", ${SONG_SLUG}, r.title, r.artist, r.album,
        r.cover_url as "coverUrl", display.song_key as "songKey", ${COUNTRIES},
        (
            select min(released.first_released) from tracks released
            where released.recording = r.recording
        ) as "firstReleased"
    from tracks copy
    join recordings r on r.recording = copy.recording
    join tracks display on display.id = r.track_id
    where copy.id = ${trackId}
      and exists (select from airings a where a.recording = r.recording)`);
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

export async function songArtists(recording: string): Promise<CreditedArtist[]> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<{ artists: CreditedArtist[] }>(
    sql`select ${artistsOf(sql`${recording}`)} as artists`,
  );
  return found?.artists ?? [];
}

export interface SongEpisode extends EpisodeSummary {
  plays: number;
  firstS: number;
  showSlug: string | null;
  showName: string | null;
}

/** The episodes a recording aired in, newest first, with how often it aired in each; only
 * one show's when `showId` is given. */
export async function songEpisodes(
  recording: string,
  showId: number | null = null,
): Promise<SongEpisode[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongEpisode>(sql`
    select
        ${SUMMARY_COLUMNS}, count(*)::int as plays, min(a.start_s) as "firstS",
        s.slug as "showSlug", s.name as "showName"
    ${WITH_RUN}
    join airings a on a.episode_id = e.id
    left join shows s on s.id = e.show_id
    where a.recording = ${recording}
      and (${showId}::bigint is null or e.show_id = ${showId})
    group by e.id, r.episode_id, r.failed, s.slug, s.name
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
    join tracks display on display.id = r.track_id
    cross join lateral (
        select count(*)::int as plays from airings where recording = o.recording
    ) heard
    where heard.plays > 0
    order by heard.plays desc, r.title, r.track_id`);
}
