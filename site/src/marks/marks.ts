import "server-only";
import type { Queryable } from "@/marks/marks-database";

/** Enough for anyone's concert-going, and a limit on what a script could fill the table with. */
export const MOST_MARKS = 2000;

/** Marks a concert as one the visitor went to. Only a concert on the site can be marked: the
 * event must exist and be a concert. Returns whether it is marked now. */
export async function markConcert(
  db: Queryable,
  person: string,
  eventId: number,
): Promise<boolean> {
  await db.query(
    `insert into concert_marks (person, source, external_id)
     select $1, e.source, e.external_id from events e
     where e.id = $2 and e.kind = 'concert'
         and (select count(*) from concert_marks where person = $1) < $3
     on conflict do nothing`,
    [person, eventId, MOST_MARKS],
  );
  return isMarked(db, person, eventId);
}

export async function unmarkConcert(db: Queryable, person: string, eventId: number): Promise<void> {
  await db.query(
    `delete from concert_marks m using events e
     where e.id = $2 and m.person = $1 and m.source = e.source and m.external_id = e.external_id`,
    [person, eventId],
  );
}

export async function isMarked(db: Queryable, person: string, eventId: number): Promise<boolean> {
  const found = await db.query(
    `select from concert_marks m join events e using (source, external_id)
     where m.person = $1 and e.id = $2`,
    [person, eventId],
  );
  return found.rowCount === 1;
}

/** Deletes every mark and favorite the visitor made, all the site keeps of them, at once. */
export async function deleteVisitorData(db: Queryable, person: string): Promise<void> {
  await db.query(
    `with marks as (delete from concert_marks where person = $1)
     delete from favorites where person = $1`,
    [person],
  );
}

/** The events of the concerts the visitor marked that are on the site now. */
export async function markedEventIds(db: Queryable, person: string): Promise<number[]> {
  const found = await db.query<{ id: number }>(
    `select e.id::int as id from concert_marks m join events e using (source, external_id)
     where m.person = $1 and e.kind = 'concert'`,
    [person],
  );
  return found.rows.map((row) => row.id);
}
