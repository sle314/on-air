import "server-only";
import { wentOnly } from "@/live/concert-filters.helpers";
import { markedEventIds } from "@/marks/marks";
import { signedInVisitor } from "@/marks/signed-in-visitor";
import type { Carried } from "@/show/show-table.helpers";

/** Whether someone is signed in, to offer them their own filters. */
export async function isSignedIn(): Promise<boolean> {
  return (await signedInVisitor()) !== null;
}

/** The concerts the visitor went to, when the address asks and someone is signed in; else
 * every one, as no one else is offered the filter. Read per request: the lists are cached for
 * everyone, the marks are the visitor's. */
export async function keptToWent<Row extends { id: number }>(
  rows: Promise<Row[]>,
  carried: Carried,
): Promise<Row[]> {
  const signedIn = wentOnly(carried) ? await signedInVisitor() : null;
  if (!signedIn) return rows;
  const [all, ids] = await Promise.all([rows, markedEventIds(signedIn.db, signedIn.person)]);
  const went = new Set(ids);
  return all.filter((concert) => went.has(concert.id));
}
