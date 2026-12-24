import "server-only";
import type { Queryable } from "@/marks/marks-database";

/** Deletes every mark and favorite the visitor made, all the site keeps of them, at once. */
export async function deleteVisitorData(db: Queryable, person: string): Promise<void> {
  await db.query(
    `with marks as (delete from concert_marks where person = $1)
     delete from favorites where person = $1`,
    [person],
  );
}
