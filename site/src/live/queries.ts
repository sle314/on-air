import { type SQL, sql } from "drizzle-orm";
import type { ArtistPhoto } from "@/artist/queries";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import type { StatsScope } from "@/db/scope";
import {
  ARTIST_IMAGE,
  inScope,
  JOIN_DISPLAY_COPY,
  PHOTO,
  SONG_COLUMNS,
  SONG_COVER,
  SONG_PHOTO,
  type SongSummary,
} from "@/db/sql";
import { artistMatches, songMatches } from "@/search/queries";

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
  /** A picture of the band, or else a cover of its songs, or null. */
  imageUrl: string | null;
  /** The picture is the band's logo. */
  imageLogo: boolean;
  /** The band's photo with what crediting it takes, for its page's header. */
  photo: ArtistPhoto | null;
}

export interface ConcertSummary {
  id: number;
  date: string;
  dayOrder: number;
  venue: string | null;
  city: string | null;
  country: string | null;
  /** Tells apart towns of one name in a country, as the name alone can't. */
  cityId: number | null;
  tour: string | null;
  /** Songs played, as counted: neither from tape nor unnamed. */
  songs: number;
}

export interface Concert extends ConcertSummary {
  title: string;
  state: string | null;
  note: string | null;
  bandName: string;
  artistSlug: string;
  /** The band's photo with what crediting it takes, for the page's header. */
  photo: ArtistPhoto | null;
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
  /** The song's own title and credit, as its page and star name it, not as the setlist did. */
  songTitle: string | null;
  songArtist: string | null;
  /** The address of the song's first artist, whether or not they have a page. */
  artistSlug: string | null;
  /** The recording's cover, else its first artist's photo. */
  coverUrl: string | null;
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
    max(e.aired_on)::text as "lastDate",
    ${ARTIST_IMAGE},
    (select ${PHOTO} from artist_images i where i.artist_id = ar.id) as photo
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
    v.name as venue, c.name as city, c.country, v.city_id::int as "cityId", tour.name as tour,
    (select count(*)::int from live_plays p where p.event_id = e.id) as songs`;

const CONCERT_PLACES = sql`
left join venues v on v.id = e.venue_id
left join cities c on c.id = v.city_id
left join tours tour on tour.id = e.tour_id`;

const CONCERTS_NEWEST_FIRST = sql`e.aired_on desc, e.day_order desc, e.id desc`;

/** Every concert of a band's series, or of one of its tours, newest first. */
export async function concertList(seriesId: number, tour?: number): Promise<ConcertSummary[]> {
  "use cache";
  cacheLoadedData();
  return rows<ConcertSummary>(sql`
    select ${CONCERT_COLUMNS}
    from events e
    ${CONCERT_PLACES}
    where e.kind = 'concert' and ${inScope({ series: seriesId, tour })}
    order by ${CONCERTS_NEWEST_FIRST}`);
}

export interface Tour {
  id: number;
  name: string;
  concerts: number;
  firstDate: string;
  lastDate: string;
}

/** The tours of a band's concerts, the latest first. */
export async function bandTours(seriesId: number): Promise<Tour[]> {
  "use cache";
  cacheLoadedData();
  return rows<Tour>(sql`
    select tour.id::int, tour.name, count(*)::int as concerts,
        min(e.aired_on)::text as "firstDate", max(e.aired_on)::text as "lastDate"
    from events e
    join tours tour on tour.id = e.tour_id
    where e.series_id = ${seriesId} and e.kind = 'concert'
    group by tour.id
    order by max(e.aired_on) desc, min(e.aired_on) desc, tour.id`);
}

export interface BandCity {
  id: number;
  name: string;
  state: string | null;
  country: string | null;
  concerts: number;
}

/** The towns a band played, with its concerts in each. */
export async function bandCities(seriesId: number): Promise<BandCity[]> {
  "use cache";
  cacheLoadedData();
  return rows<BandCity>(sql`
    select c.id::int, c.name, c.state, c.country, count(*)::int as concerts
    from events e
    join venues v on v.id = e.venue_id
    join cities c on c.id = v.city_id
    where e.series_id = ${seriesId} and e.kind = 'concert'
    group by c.id
    order by c.name, c.state nulls first, c.id`);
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
    order by ${CONCERTS_NEWEST_FIRST}
    limit ${limit}`);
}

export async function getConcert(id: number): Promise<Concert | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<Concert>(sql`
    select ${CONCERT_COLUMNS}, e.title, c.state, e.note,
        s.name as "bandName", ar.slug as "artistSlug",
        (select ${PHOTO} from artist_images i where i.artist_id = ar.id) as photo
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
        r.title as "songTitle", r.artist as "songArtist",
        (select ar.slug from track_artists lead join artists ar on ar.id = lead.artist_id
            where lead.track_id = t.id and lead.position = 0) as "artistSlug",
        ${SONG_COVER}
    from event_songs song
    join events e on e.id = song.event_id
    join series s on s.id = e.series_id
    join event_sets part on part.event_id = song.event_id and part.number = song.set_number
    left join tracks t on t.id = song.track_id
    left join recordings r on r.recording = t.recording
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
    order by ${CONCERTS_NEWEST_FIRST}`);
}

/** A song as one band played it live, and how. */
export interface BandSong extends SongSummary {
  recording: string;
  /** The artist's photo shown instead when there is no cover. */
  photo: ArtistPhoto | null;
  plays: number;
  concerts: number;
  /** Concerts it was the first counted song of. */
  opened: number;
  /** Concerts it was the last counted song of. */
  closed: number;
  /** Times it was played in an encore. */
  encores: number;
  firstPlayed: string;
  lastPlayed: string;
}

/** The song at this address as the band of this series played it; undefined when the band
 * never did. Tapes and songs nobody named never count, nor open or close a concert. */
export async function bandSong(seriesId: number, songSlug: string): Promise<BandSong | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<BandSong>(sql`
    with song as (
        select slug.recording from recording_slugs slug where slug.slug = ${songSlug}
    ), counted as (
        select s.event_id, s.position, part.encore, t.recording, e.aired_on
        from event_songs s
        join tracks t on t.id = s.track_id
        join events e on e.id = s.event_id
        join event_sets part on part.event_id = s.event_id and part.number = s.set_number
        where e.series_id = ${seriesId} and not s.tape
          and s.event_id in (
              select p.event_id from live_plays p where p.recording = (select recording from song)
          )
    ), ends as (
        select event_id, min(position) as first, max(position) as last
        from counted group by event_id
    ), mine as (
        select c.*, c.position = ends.first as opens, c.position = ends.last as closes
        from counted c join ends using (event_id)
        where c.recording = (select recording from song)
    )
    select
        ${SONG_COLUMNS}, ${SONG_PHOTO}, r.recording,
        (select count(*)::int from mine) as plays,
        (select count(distinct event_id)::int from mine) as concerts,
        (select count(distinct event_id)::int from mine where opens) as opened,
        (select count(distinct event_id)::int from mine where closes) as closed,
        (select count(*)::int from mine where encore is not null) as encores,
        (select min(aired_on)::text from mine) as "firstPlayed",
        (select max(aired_on)::text from mine) as "lastPlayed"
    from recordings r
    ${JOIN_DISPLAY_COPY}
    where r.recording = (select recording from song) and exists (select from mine)`);
  return found;
}

/** The addresses of each band's `limit` most played songs. */
export async function bandSongAddresses(
  limit: number,
): Promise<{ artistSlug: string; songSlug: string }[]> {
  "use cache";
  cacheLoadedData();
  return rows(sql`
    select ar.slug as "artistSlug", slug.slug as "songSlug"
    from (
        select e.series_id, p.recording,
            row_number() over (
                partition by e.series_id order by count(*) desc, p.recording
            ) as place
        from live_plays p
        join events e on e.id = p.event_id
        group by e.series_id, p.recording
    ) top
    join series s on s.id = top.series_id
    join artists ar on ar.id = s.artist_id
    join recording_slugs slug on slug.recording = top.recording
    where top.place <= ${limit}
    order by ar.slug, top.place`);
}

/** A counted song of a band's concert, in the order played. */
export interface SetlistPlay {
  concert: number;
  date: string;
  recording: string;
  encore: boolean;
}

/** Every counted song of a band's concerts, or of one tour's, concert by concert from the
 * first, each in the order played. */
export async function bandSetlists(seriesId: number, tour?: number): Promise<SetlistPlay[]> {
  "use cache";
  cacheLoadedData();
  return rows<SetlistPlay>(sql`
    select p.event_id::int as concert, e.aired_on::text as date, p.recording,
        part.encore is not null as encore
    from live_plays p
    join events e on e.id = p.event_id
    join event_songs s on s.event_id = p.event_id and s.position = p.position
    join event_sets part on part.event_id = s.event_id and part.number = s.set_number
    where ${inScope({ series: seriesId, tour })}
    order by e.aired_on, coalesce(e.day_order, 0), e.id, p.position`);
}

/** Every band whose concerts are loaded, the one playing most recently first. */
export async function liveSeriesList(): Promise<LiveSeries[]> {
  "use cache";
  cacheLoadedData();
  return rows<LiveSeries>(
    sql`${LIVE_SERIES} group by s.id, ar.id order by max(e.aired_on) desc nulls last, s.name`,
  );
}

export interface BandConcert extends ConcertSummary {
  /** The band's series: the band itself, where two may share an artist. */
  seriesId: number;
  bandName: string;
  artistSlug: string;
  imageUrl: string | null;
  imageLogo: boolean;
}

/** Every concert of every band, or of the band with this series id, the latest first. */
export async function everyConcert(seriesId?: number): Promise<BandConcert[]> {
  "use cache";
  cacheLoadedData();
  return rows<BandConcert>(sql`
    with bands as (
        select s.id, s.name, ar.slug, ${ARTIST_IMAGE}
        from series s join artists ar on ar.id = s.artist_id
        where s.kind = 'live' ${seriesId === undefined ? sql`` : sql`and s.id = ${seriesId}`}
    )
    select ${CONCERT_COLUMNS}, b.id::int as "seriesId",
        b.name as "bandName",
        b.slug as "artistSlug",
        b."imageUrl",
        b."imageLogo"
    from events e
    join bands b on b.id = e.series_id
    ${CONCERT_PLACES}
    where e.kind = 'concert'
    order by ${CONCERTS_NEWEST_FIRST}`);
}

/** A song as one band played it live, for the radio's pages of the song or its artist. */
export interface LivePerformance {
  bandName: string;
  artistSlug: string;
  songSlug: string;
  title: string;
  plays: number;
  concerts: number;
  lastDate: string;
}

const PERFORMANCES = (recordings: SQL, notBy: SQL) => sql`
    select s.name as "bandName", ar.slug as "artistSlug", slug.slug as "songSlug", r.title,
        count(*)::int as plays, count(distinct p.event_id)::int as concerts,
        max(e.aired_on)::text as "lastDate"
    from live_plays p
    join events e on e.id = p.event_id
    join series s on s.id = e.series_id
    join artists ar on ar.id = s.artist_id
    join recordings r on r.recording = p.recording
    join recording_slugs slug on slug.recording = p.recording
    where p.recording = any(array(${recordings})) and ${notBy}
    group by s.id, ar.slug, slug.slug, r.title, p.recording
    order by plays desc, s.name, r.title`;

/** The bands that played this recording live. */
export async function livePerformancesOf(recording: string): Promise<LivePerformance[]> {
  "use cache";
  cacheLoadedData();
  return rows<LivePerformance>(PERFORMANCES(sql`select ${recording}::text`, sql`true`));
}

/** The songs of this artist other bands played live, its own concerts left out. */
export async function liveCoversOf(artistId: number): Promise<LivePerformance[]> {
  "use cache";
  cacheLoadedData();
  return rows<LivePerformance>(
    PERFORMANCES(
      sql`select t.recording from track_artists credit
          join tracks t on t.id = credit.track_id where credit.artist_id = ${artistId}`,
      sql`s.artist_id <> ${artistId}`,
    ),
  );
}

// Any visitor can send a new query, so search results are kept only briefly.

/** The songs bands played live whose folded "artist title" holds the folded query, each as
 * one band played it, most played first. */
export async function searchLiveSongs(key: string): Promise<LivePerformance[]> {
  "use cache";
  cacheLoadedData("minutes");
  return rows<LivePerformance>(
    PERFORMANCES(sql`select r.recording from recordings r where ${songMatches(key)}`, sql`true`),
  );
}

/** The bands whose folded name holds the folded query, the one playing most recently first. */
export async function searchBands(key: string): Promise<LiveSeries[]> {
  "use cache";
  cacheLoadedData("minutes");
  return rows<LiveSeries>(sql`
    ${LIVE_SERIES} and ${artistMatches(key)}
    group by s.id, ar.id order by max(e.aired_on) desc nulls last, s.name`);
}

export interface AlbumSong {
  title: string;
  /** The band's recordings of it played live, under whatever version they were listed. */
  recordings: string[];
}

export interface BandAlbum {
  id: number;
  title: string;
  kind: "album" | "ep";
  /** As precise as known: "2017", "2017-08" or "2017-08-25". */
  released: string | null;
  songs: AlbumSong[];
}

/** A band's studio albums and EPs, oldest first, each song with the recordings of it played at
 * the band's concerts, as load matched them by title, a cover's too. */
export async function bandAlbums(seriesId: number): Promise<BandAlbum[]> {
  "use cache";
  cacheLoadedData();
  return rows<BandAlbum>(sql`
    select a.id::int, a.title, a.kind, a.released,
      coalesce(json_agg(json_build_object('title', s.title, 'recordings', array(
        select distinct p.recording from live_plays p
        join events e on e.id = p.event_id
        join album_song_tracks m on m.track_id = p.track_id
        where e.series_id = a.series_id and (m.album_id, m.ord) = (s.album_id, s.ord)
        order by p.recording
      )) order by s.ord) filter (where s.album_id is not null), '[]') as songs
    from albums a
    left join album_songs s on s.album_id = a.id
    where a.series_id = ${seriesId}
    group by a.id
    order by a.ord`);
}
