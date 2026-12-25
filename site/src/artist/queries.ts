import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import type { StatsScope } from "@/db/scope";
import {
  ARTIST_COUNTRIES,
  ARTIST_SONG_COVER,
  ARTIST_SUMMARY_COLUMNS,
  type ArtistSummary,
  airDate,
  airingsPerRecording,
  creditedArtists,
  creditsOf,
  creditsOfArtistSlugs,
  FIRST_RELEASED,
  inScope,
  ONLY_CREDITED_AIRINGS,
  SONG_COLUMNS,
  SONG_GROUP_BY,
  type SongWithPlays,
} from "@/db/sql";
import { WITH_SHOW } from "@/episode/queries";

export interface Artist {
  id: number;
  name: string;
  nameKey: string;
  slug: string;
  /** ISO codes of the countries it belongs to, former states such as "YU" last. */
  countries: string[];
  plays: number;
  songs: number;
  episodes: number;
  firstAired: string;
  lastAired: string;
  photo: ArtistPhoto | null;
  /** A cover of one of its songs, shown when there is no photo. */
  songCover: string | null;
  /** The slug of the show it aired in most, if any aired it. */
  mainShow: string | null;
}

/** A photo of the artist from an outside service, with what crediting it takes. */
export interface ArtistPhoto {
  url: string;
  pageUrl: string;
  author: string | null;
  licence: string | null;
  licenceUrl: string | null;
}

/** The artist with this address, as `getArtist` takes it. */
export async function artistBySlug(slug: string): Promise<number | undefined> {
  "use cache";
  cacheLoadedData();
  const [found] = await rows<{ id: number }>(sql`select id::int from artists where slug = ${slug}`);
  return found?.id;
}

/** The addresses of every artist with a page: credited on an aired song, or a band whose
 * concerts are loaded. */
export async function artistsWithPage(): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const artists = await rows<{ slug: string }>(sql`
    with ${creditedArtists}
    select ar.slug from artists ar
    join credited c on c.artist_id = ar.id
    where exists (select from radio_plays a where a.recording = c.recording)
    union
    select ar.slug from series s join artists ar on ar.id = s.artist_id where s.kind = 'live'`);
  return artists.map((artist) => artist.slug);
}

/** The addresses of the artists credited on an aired song: the ones with a radio page. */
export async function creditedArtistSlugs(): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const artists = await rows<{ slug: string }>(sql`
    with ${creditedArtists}
    select distinct ar.slug
    from artists ar
    join credited c on c.artist_id = ar.id
    where exists (select from radio_plays a where a.recording = c.recording)`);
  return artists.map((artist) => artist.slug);
}

/** The addresses of the `limit` most aired artists, ties in address order. */
export async function mostAiredArtistSlugs(limit: number): Promise<string[]> {
  "use cache";
  cacheLoadedData();
  const artists = await rows<{ slug: string }>(sql`
    with ${creditedArtists}, ${airingsPerRecording}
    select ar.slug
    from artists ar
    join credited c on c.artist_id = ar.id
    join airings_per_recording a on a.recording = c.recording
    group by ar.id
    order by sum(a.airings) desc, ar.slug
    limit ${limit}`);
  return artists.map((artist) => artist.slug);
}

/** The artists with these addresses credited on an aired song, in no order. Not cached: each
 * visitor asks for their own few. */
export async function airedArtistsBySlugs(slugs: readonly string[]): Promise<ArtistSummary[]> {
  return rows<ArtistSummary>(sql`
    with ${creditsOfArtistSlugs(slugs)}
    select
        ${ARTIST_SUMMARY_COLUMNS}
    from radio_plays a
    join radio_events e on e.id = a.event_id
    join credited c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where ${ONLY_CREDITED_AIRINGS}
    group by ar.id`);
}

/** An artist the site credits with at least one airing; others have no page. */
export async function getArtist(id: number): Promise<Artist | undefined> {
  "use cache";
  cacheLoadedData();
  const [artist] = await rows<Artist>(sql`
    with ${creditsOf(id)}
    select
        ar.id::int, ar.name, ar.name_key as "nameKey", ar.slug, ${ARTIST_COUNTRIES},
        count(*)::int as plays,
        count(distinct a.recording)::int as songs,
        count(distinct a.event_id)::int as episodes,
        min(${airDate("e")})::text as "firstAired",
        max(${airDate("e")})::text as "lastAired",
        (
            select json_build_object(
                'url', i.url, 'pageUrl', i.page_url, 'author', i.author,
                'licence', i.licence, 'licenceUrl', i.licence_url
            )
            from artist_images i where i.artist_id = ar.id
        ) as photo,
        ${ARTIST_SONG_COVER},
        mode() within group (order by s.slug) as "mainShow"
    from artists ar
    join credited c on c.artist_id = ar.id
    join radio_plays a on a.recording = c.recording
    join radio_events e on e.id = a.event_id
    ${WITH_SHOW}
    where ar.id = ${id} and ${ONLY_CREDITED_AIRINGS}
    group by ar.id`);
  return artist;
}

export interface ArtistSong extends SongWithPlays {
  /** The earliest known release: "1985", "1985-05" or "1985-05-12". */
  firstReleased: string | null;
  genre: string | null;
  label: string | null;
}

/** An artist's songs, most played first, counted over the episodes of `scope`. */
export async function artistSongs(artistId: number, scope: StatsScope = {}): Promise<ArtistSong[]> {
  "use cache";
  cacheLoadedData();
  return rows<ArtistSong>(sql`
    with ${creditsOf(artistId)}
    select
        ${SONG_COLUMNS},
        ${FIRST_RELEASED},
        display.genre,
        display.label,
        count(*)::int as plays,
        max(${airDate("e")})::text as "lastAired"
    from credited c
    join recordings r on r.recording = c.recording
    join tracks display on display.id = r.track_id
    join radio_plays a on a.recording = c.recording
    join radio_events e on e.id = a.event_id
    where c.artist_id = ${artistId} and ${ONLY_CREDITED_AIRINGS}
      and ${inScope(scope)}
    group by ${SONG_GROUP_BY}
    order by plays desc, "lastAired" desc, r.title, r.track_id`);
}

/** An artist's plays within one show. */
export interface ArtistShow {
  id: number;
  slug: string;
  name: string;
  plays: number;
  songs: number;
  episodes: number;
  firstAired: string;
  lastAired: string;
}

/** The shows that aired an artist, most plays first. Guest mixes belong to no show. */
export async function artistShows(artistId: number): Promise<ArtistShow[]> {
  "use cache";
  cacheLoadedData();
  return rows<ArtistShow>(sql`
    with ${creditsOf(artistId)}
    select
        s.id::int, s.slug, s.name,
        count(*)::int as plays,
        count(distinct a.recording)::int as songs,
        count(distinct a.event_id)::int as episodes,
        min(${airDate("e")})::text as "firstAired",
        max(${airDate("e")})::text as "lastAired"
    from credited c
    join radio_plays a on a.recording = c.recording
    join radio_events e on e.id = a.event_id
    join radio_series s on s.id = e.series_id
    where c.artist_id = ${artistId} and ${ONLY_CREDITED_AIRINGS}
    group by s.id, s.slug, s.name
    order by plays desc, s.name`);
}
