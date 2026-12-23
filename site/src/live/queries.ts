import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import type { StatsScope } from "@/db/scope";
import { inScope } from "@/db/sql";

/** A band's concerts, as the series of its artist. */
export interface LiveSeries {
  id: number;
  name: string;
  artistSlug: string;
  concerts: number;
  /** Concerts with at least one song played that is known. */
  known: number;
  songs: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface ConcertSummary {
  id: number;
  date: string;
  dayOrder: number;
  venue: string | null;
  city: string | null;
  country: string | null;
  tour: string | null;
  /** Songs played, as counted: neither from tape nor unnamed. */
  songs: number;
}

export interface Concert extends ConcertSummary {
  title: string;
  state: string | null;
  note: string | null;
  url: string;
  bandName: string;
  artistSlug: string;
}

export interface ConcertSong {
  position: number;
  setNumber: number;
  setName: string | null;
  encore: number | null;
  title: string;
  artist: string | null;
  cover: boolean;
  tape: boolean;
  guest: string | null;
  note: string | null;
  /** The song's address, whether or not it has a page. */
  songSlug: string | null;
  /** The address of the song's first artist, whether or not they have a page. */
  artistSlug: string | null;
}

const LIVE_SERIES = sql`
select
    s.id::int, s.name, ar.slug as "artistSlug",
    count(e.id)::int as concerts,
    count(e.id) filter (where exists (select from live_plays p where p.event_id = e.id))::int
        as known,
    (select count(distinct p.recording)::int from live_plays p
        join events played on played.id = p.event_id where played.series_id = s.id) as songs,
    min(e.aired_on)::text as "firstDate",
    max(e.aired_on)::text as "lastDate"
from series s
join artists ar on ar.id = s.artist_id
left join events e on e.series_id = s.id and e.kind = 'concert'
where s.kind = 'live'`;

/** The concerts of the artist with this address, when a band's setlists are loaded for it. */
export async function liveSeriesOf(artistSlug: string): Promise<LiveSeries | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<LiveSeries>(
    sql`${LIVE_SERIES} and ar.slug = ${artistSlug} group by s.id, ar.id order by s.id limit 1`,
  );
  return found;
}

/** A band's concerts by their series' id, when the series is a band's. */
export async function liveSeriesById(id: number): Promise<LiveSeries | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<LiveSeries>(sql`${LIVE_SERIES} and s.id = ${id} group by s.id, ar.id`);
  return found;
}

/** The addresses of the artists whose concerts are loaded. */
export async function liveArtistSlugs(): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const found = await rows<{ slug: string }>(sql`
    select distinct ar.slug from series s join artists ar on ar.id = s.artist_id
    where s.kind = 'live' order by ar.slug`);
  return found.map((artist) => artist.slug);
}

const CONCERT_COLUMNS = sql`
    e.id::int, e.aired_on::text as date, coalesce(e.day_order, 0)::int as "dayOrder",
    v.name as venue, c.name as city, c.country, tour.name as tour,
    (select count(*)::int from live_plays p where p.event_id = e.id) as songs`;

const CONCERT_PLACES = sql`
left join venues v on v.id = e.venue_id
left join cities c on c.id = v.city_id
left join tours tour on tour.id = e.tour_id`;

/** Every concert of a band's series, newest first. */
export async function concertList(seriesId: number): Promise<ConcertSummary[]> {
  "use cache";
  cacheLoadedData();
  return rows<ConcertSummary>(sql`
    select ${CONCERT_COLUMNS}
    from events e
    ${CONCERT_PLACES}
    where e.series_id = ${seriesId} and e.kind = 'concert'
    order by e.aired_on desc, e.day_order desc, e.id desc`);
}

/** The addresses of the `limit` newest concerts. */
export async function newestConcerts(
  limit: number,
): Promise<(Pick<ConcertSummary, "id" | "date" | "city"> & { artistSlug: string })[]> {
  "use cache";
  cacheLoadedData();
  return rows(sql`
    select e.id::int, e.aired_on::text as date, c.name as city, ar.slug as "artistSlug"
    from events e
    join series s on s.id = e.series_id
    join artists ar on ar.id = s.artist_id
    left join venues v on v.id = e.venue_id
    left join cities c on c.id = v.city_id
    where e.kind = 'concert'
    order by e.aired_on desc, e.day_order desc, e.id desc
    limit ${limit}`);
}

export async function getConcert(id: number): Promise<Concert | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<Concert>(sql`
    select ${CONCERT_COLUMNS}, e.title, c.state, e.note, e.url,
        s.name as "bandName", ar.slug as "artistSlug"
    from events e
    join series s on s.id = e.series_id
    join artists ar on ar.id = s.artist_id
    ${CONCERT_PLACES}
    where e.id = ${id} and e.kind = 'concert'`);
  return found;
}

/** A concert's songs in the order played, across its sets and encores. */
export async function concertSongs(concertId: number): Promise<ConcertSong[]> {
  "use cache";
  cacheLoadedData();
  return rows<ConcertSong>(sql`
    select
        song.position::int, song.set_number::int as "setNumber", part.name as "setName",
        part.encore::int, song.title, song.artist,
        song.artist is distinct from s.name as cover,
        song.tape, song.guest, song.note,
        (select slug.slug from recording_slugs slug where slug.recording = t.recording)
            as "songSlug",
        (select ar.slug from track_artists lead join artists ar on ar.id = lead.artist_id
            where lead.track_id = t.id and lead.position = 0) as "artistSlug"
    from event_songs song
    join events e on e.id = song.event_id
    join series s on s.id = e.series_id
    join event_sets part on part.event_id = song.event_id and part.number = song.set_number
    left join tracks t on t.id = song.track_id
    where song.event_id = ${concertId}
    order by song.position`);
}

/** The concerts of a scope where the song of this track was played, newest first. */
export async function concertsPlaying(
  trackId: number,
  scope: StatsScope,
): Promise<ConcertSummary[]> {
  "use cache";
  cacheLoadedData();
  return rows<ConcertSummary>(sql`
    select ${CONCERT_COLUMNS}
    from events e
    ${CONCERT_PLACES}
    where e.kind = 'concert' and ${inScope(scope)}
      and e.id = any(array(
          select p.event_id from live_plays p
          where p.recording = (select t.recording from tracks t where t.id = ${trackId})
      ))
    order by e.aired_on desc, e.day_order desc, e.id desc`);
}
