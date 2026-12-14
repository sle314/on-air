import { sql } from "drizzle-orm";

/** An episode's air date: the one its listing gave, else the day it was published (UTC).
 * Text, so it stays a calendar day instead of becoming a time-zone-shifted Date. */
export const airDate = (episode: string) =>
  sql.raw(`coalesce(${episode}.aired_on, (${episode}.published_at at time zone 'UTC')::date)`);

/** Which artists an airing of a recording credits: those of its copies identified by a music
 * service (by their first credit), else those of its display copy. A copy known only by its
 * unsplit credit ("A & B") would otherwise add a third artist beside A and B. */
export const creditedArtists = sql`
credited as (
    select distinct t.recording, credit.artist_id
    from tracks t
    join track_artists credit on credit.track_id = t.id
    where exists (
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
    )
)`;
