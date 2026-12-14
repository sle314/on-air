import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, creditedArtists } from "./sql";

export interface Song {
  recording: string;
  trackId: number;
  title: string;
  artist: string;
  album: string | null;
  coverUrl: string | null;
  songKey: string;
}

/** The song a track belongs to, shown as its recording's display copy: any copy's id finds it.
 * Like artists, a song has a page only once it has aired. */
export async function getSong(trackId: number): Promise<Song | undefined> {
  "use cache";
  cacheLoadedData();
  const [song] = await rows<Song>(sql`
    select
        r.recording, r.track_id::int as "trackId", r.title, r.artist, r.album,
        r.cover_url as "coverUrl", display.song_key as "songKey"
    from tracks copy
    join recordings r on r.recording = copy.recording
    join tracks display on display.id = r.track_id
    where copy.id = ${trackId}
      and exists (select from airings a where a.recording = r.recording)`);
  return song;
}

export interface CreditedArtist {
  id: number;
  name: string;
  nameKey: string;
}

export async function songArtists(recording: string): Promise<CreditedArtist[]> {
  "use cache";
  cacheLoadedData();
  return rows<CreditedArtist>(sql`
    with ${creditedArtists}
    select ar.id::int, ar.name, ar.name_key as "nameKey"
    from credited c
    join artists ar on ar.id = c.artist_id
    where c.recording = ${recording}
    order by (
        select min(credit.position) from track_artists credit
        join tracks t on t.id = credit.track_id
        where t.recording = c.recording and credit.artist_id = c.artist_id
    ), ar.name`);
}

export interface SongAiring {
  startS: number;
  episodeId: number;
  episodeTitle: string;
  airDate: string;
  showSlug: string | null;
  showName: string | null;
}

/** Every airing of a recording, newest first. */
export async function songAirings(recording: string): Promise<SongAiring[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongAiring>(sql`
    select
        a.start_s as "startS", e.id::int as "episodeId", e.title as "episodeTitle",
        ${airDate("e")}::text as "airDate", s.slug as "showSlug", s.name as "showName"
    from airings a
    join episodes e on e.id = a.episode_id
    left join shows s on s.id = e.show_id
    where a.recording = ${recording}
    order by "airDate" desc, e.id desc, a.start_s`);
}

export interface SongVersion {
  trackId: number;
  title: string;
  artist: string;
  songKey: string;
  airings: number;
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
    select
        r.track_id::int as "trackId", r.title, r.artist, display.song_key as "songKey",
        heard.airings
    from others o
    cross join lateral (
        select track_id, title, artist from recordings where recording = o.recording
    ) r
    join tracks display on display.id = r.track_id
    cross join lateral (
        select count(*)::int as airings from airings where recording = o.recording
    ) heard
    where heard.airings > 0
    order by heard.airings desc, r.title`);
}
