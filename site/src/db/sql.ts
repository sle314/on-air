import { type SQL, sql } from "drizzle-orm";
import type { StatsScope } from "@/db/scope";

/** An episode's air date: the one its listing gave, else the day it was published (UTC).
 * Text, so it stays a calendar day instead of becoming a time-zone-shifted Date. */
export const airDate = (episode: string) =>
  sql.raw(`coalesce(${episode}.aired_on, (${episode}.published_at at time zone 'UTC')::date)`);

/** Which of a track's credits count for its recording: those of copies identified by a music
 * service (by their first credit), else those of the recording's display copy. A copy known
 * only by its unsplit credit ("A & B") would otherwise add a third artist beside A and B. */
const COUNTED_CREDIT = sql`
    exists (
        select from track_artists lead join artist_external_ids x on x.artist_id = lead.artist_id
        where lead.track_id = t.id and lead.position = 0
    ) or (
        not exists (
            select from tracks other
            join track_artists lead on lead.track_id = other.id and lead.position = 0
            join artist_external_ids x on x.artist_id = lead.artist_id
            where other.recording = t.recording
        )
        and t.id = (select r.track_id from recordings r where r.recording = t.recording)
    )`;

/** `column in (...)`, matching nothing for an empty list, which SQL itself refuses. */
export function inList(column: SQL, values: readonly (string | number)[]): SQL {
  if (values.length === 0) return sql`false`;
  return sql`${column} in (${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )})`;
}

/** Keeps the episode `e` to a scope. */
export function inScope({ series, from, to, episodes, tour }: StatsScope): SQL {
  const conditions = [
    series === undefined ? undefined : sql`e.series_id = ${series}`,
    from === undefined ? undefined : sql`${airDate("e")} >= ${from}::date`,
    to === undefined ? undefined : sql`${airDate("e")} <= ${to}::date`,
    episodes === undefined ? undefined : inList(sql`e.id`, episodes),
    tour === undefined ? undefined : sql`e.tour_id = ${tour}`,
  ].filter((condition) => condition !== undefined);
  return conditions.length > 0 ? sql.join(conditions, sql` and `) : sql`true`;
}

export const creditedArtists = creditsOf(null);

/** How often each recording aired, as `airings`. */
export const airingsPerRecording = sql`
airings_per_recording as (select recording, count(*) as airings from radio_plays group by recording)`;

/** The artists each recording credits, with their first credit position; only the given
 * artist's recordings when one is given. */
export function creditsOf(artistId: number | null) {
  return creditsWhere(sql`(${artistId}::bigint is null or credit.artist_id = ${artistId})`);
}

/** The credits of the artists with these addresses, as `creditsOf` gives them. */
export function creditsOfArtistSlugs(slugs: readonly string[]) {
  return creditsWhere(
    sql`credit.artist_id in (select ar.id from artists ar where ${inList(sql`ar.slug`, slugs)})`,
  );
}

function creditsWhere(artistFilter: SQL) {
  return sql`
credited as (
    select t.recording, credit.artist_id, min(credit.position) as position
    from tracks t
    join track_artists credit on credit.track_id = t.id
    where ${artistFilter} and (${COUNTED_CREDIT})
    group by t.recording, credit.artist_id
)`;
}

/** Restricts the `radio_plays` view to the recordings in `credited`. A join can't reach inside
 * the view, which would then be built for every play in the database; this filter can. */
export const ONLY_CREDITED_AIRINGS = sql`a.recording = any(array(select recording from credited))`;

export interface CreditedArtist {
  id: number;
  name: string;
  nameKey: string;
  slug: string;
}

export interface ArtistSummary extends CreditedArtist {
  plays: number;
  songs: number;
  lastAired?: string;
  imageUrl: string | null;
  /** The image is the band's logo. */
  imageLogo: boolean;
}

/** One recording's credited artists as a JSON array in credit order. A scalar subquery, so it
 * never joins into (and multiplies) the rows a query counts. */
export const artistsOf = (recording: SQL) => sql`(
    select coalesce(
        json_agg(
            json_build_object(
                'id', ar.id::int, 'name', ar.name, 'nameKey', ar.name_key, 'slug', ar.slug
            )
            order by c.position, ar.name
        ),
        '[]'::json
    )
    from (
        select credit.artist_id, min(credit.position) as position
        from tracks t
        join track_artists credit on credit.track_id = t.id
        where t.recording = ${recording} and (${COUNTED_CREDIT})
        group by credit.artist_id
    ) c
    join artists ar on ar.id = c.artist_id
)`;

/** The page address part of the recording `r`. */
export const SONG_SLUG = sql`(
    select s.slug from recording_slugs s where s.recording = r.recording
) as slug`;

/** The album and year of the display copy, only when another recording has the very same
 * artist and title (a live take or a reissue under its own ISRC), so the two can be told apart. */
const EDITION = sql`
    case when exists (
        select from tracks twin
        where twin.version_key = display.version_key and twin.song_key = display.song_key
            and twin.recording <> r.recording and display.version_key <> ''
    ) then nullif(concat_ws(', ', nullif(display.album, ''), left(display.released, 4)), '')
    end as edition`;

/** A column of the photo of the first credited artist of the recording `r` that has one, `i`
 * in `artist_images`, in the order `artistsOf` credits them. */
const firstArtistPhoto = (column: SQL) => sql`(
    select ${column}
    from tracks t
    join track_artists credit on credit.track_id = t.id
    join artists ar on ar.id = credit.artist_id
    join artist_images i on i.artist_id = credit.artist_id
    where t.recording = r.recording and (${COUNTED_CREDIT})
    order by credit.position, ar.name
    limit 1
)`;

/** A photo with what crediting it takes, as `ArtistPhoto`, from `i` in `artist_images`. */
export const PHOTO = sql`json_build_object(
    'url', i.url, 'logo', i.kind = 'logo', 'pageUrl', i.page_url, 'author', i.author,
    'licence', i.licence, 'licenceUrl', i.licence_url
)`;

/** The cover of the recording `r`: its single's or album's, else the one its scan came with,
 * which is often a compilation's. */
export const RECORDING_COVER = sql`coalesce(
    (select c.url from recording_covers c where c.recording = r.recording), r.cover_url
)`;

/** The cover of the recording `r`, or else its artist's photo: most songs known only from a
 * band's setlists have no cover. */
export const SONG_COVER = sql`coalesce(${RECORDING_COVER}, ${firstArtistPhoto(sql`i.url`)})
        as "coverUrl",
    (${RECORDING_COVER} is null
        and coalesce(${firstArtistPhoto(sql`i.kind = 'logo'`)}, false)) as "coverLogo"`;

/** The artist's photo a page shows for the recording `r`, with its credit, when it has no
 * cover. */
export const SONG_PHOTO = sql`
    case when ${RECORDING_COVER} is null then ${firstArtistPhoto(PHOTO)} end as photo`;

/** What every song row shows: its display copy's title, credit, slug key and cover, and its
 * credited artists. `r` is a `recordings` row and `display` its display copy in `tracks`; a
 * grouped query must group by `SONG_GROUP_BY` too. */
export const SONG_COLUMNS = sql`
    r.track_id::int as "trackId", ${SONG_SLUG}, r.title, r.artist,
    display.song_key as "songKey", ${SONG_COVER},
    ${artistsOf(sql`r.recording`)} as artists, ${EDITION}`;

/** Joins the display copy of the recordings row `r` as `display`, for `SONG_COLUMNS`. */
export const JOIN_DISPLAY_COPY = sql`join tracks display on display.id = r.track_id`;

/** Joins the recording, as `r`, and its display copy, as `display`, for `SONG_COLUMNS`. */
export const joinSong = (recording: SQL) =>
  sql`join recordings r on r.recording = ${recording} ${JOIN_DISPLAY_COPY}`;

/** `recordings` is a view, so grouping by its key doesn't cover its other columns. */
export const SONG_GROUP_BY = sql`r.recording, r.track_id, r.title, r.artist, r.cover_url, display.id`;

/** The earliest known release of any copy of the recording `r`: "1985", "1985-05" or
 * "1985-05-12". */
export const FIRST_RELEASED = sql`(
    select min(released.first_released) from tracks released
    where released.recording = r.recording
) as "firstReleased"`;

/** The countries of the recording `r`, today's states first, as an array column. */
export const COUNTRIES = sql`
    array(
        select rc.country from recording_countries rc
        where rc.recording = r.recording
        order by rc.former, rc.country
    ) as countries`;

export interface SongSummary {
  trackId: number;
  slug: string;
  title: string;
  artist: string;
  songKey: string;
  coverUrl: string | null;
  /** The cover is the artist's logo, standing in for a missing cover. */
  coverLogo: boolean;
  artists: CreditedArtist[];
  /** Album and year, e.g. "Živa Pička, 2009", when another recording shares the title. */
  edition: string | null;
}

/** A song with its radio plays, when it aired, and its latest live play, when played live. */
export type SongWithOptionalPlays = SongSummary & {
  plays?: number;
  lastAired?: string;
  lastPlayed?: string;
};

export interface SongWithPlays extends SongSummary {
  plays: number;
  lastAired: string;
}

/** A cover of the artist `ar`'s songs, standing in for a photo: the first single's or album's,
 * else the first that came with its scan. */
const songCover = sql`(
    select coalesce(c.url, t.cover_url) from track_artists credit
    join tracks t on t.id = credit.track_id
    left join recording_covers c on c.recording = t.recording
    where credit.artist_id = ar.id and coalesce(c.url, t.cover_url) is not null
    order by c.url is null, t.id
    limit 1
)`;

export const ARTIST_SONG_COVER = sql`${songCover} as "songCover"`;

/** The address of the picture of the artist `ar`, or else of a cover of its songs, or null; and
 * whether it is the band's logo. */
export const ARTIST_IMAGE = sql`coalesce(
    (select i.url from artist_images i where i.artist_id = ar.id), ${songCover}
) as "imageUrl",
    coalesce((select i.kind = 'logo' from artist_images i where i.artist_id = ar.id), false)
        as "imageLogo"`;

/** The columns of `ArtistSummary` for the artist `ar`, grouped by `ar.id` over its plays `a`
 * of the events `e`. */
export const ARTIST_SUMMARY_COLUMNS = sql`
    ar.id::int, ar.name, ar.name_key as "nameKey", ar.slug, ${ARTIST_IMAGE},
    count(*)::int as plays,
    count(distinct a.recording)::int as songs,
    max(${airDate("e")})::text as "lastAired"`;

/** The countries of the artist `ar`, its state today first, as an array column. */
export const ARTIST_COUNTRIES = sql`array(
    select ac.country from artist_countries ac
    where ac.artist_id = ar.id
    order by ac.former, ac.country
) as countries`;
