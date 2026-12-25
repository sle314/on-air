import "server-only";
import { getTranslations } from "next-intl/server";
import { wentOnly } from "@/live/concert-filters.helpers";
import { markedEventIds } from "@/marks/marks";
import { signedInVisitor } from "@/marks/signed-in-visitor";
import type { Carried, Kept } from "@/show/show-table.helpers";

/** Whether someone is signed in, to offer them their own filters. */
export async function isSignedIn(): Promise<boolean> {
  return (await signedInVisitor()) !== null;
}

/** The concerts the visitor went to, when the address asks and someone is signed in; else
 * every one, as no one else is offered the filter. Read per request: the lists are cached for
 * everyone, the marks are the visitor's. When the marks can't be read, every concert stays,
 * with a note, rather than the whole page failing. */
export async function keptToWent<Row extends { id: number }>(
  rows: Row[],
  carried: Carried,
): Promise<Kept<Row>> {
  const signedIn = wentOnly(carried) ? await signedInVisitor() : null;
  if (!signedIn) return { rows, note: null };
  try {
    const went = new Set(await markedEventIds(signedIn.db, signedIn.person));
    return { rows: rows.filter((concert) => went.has(concert.id)), note: null };
  } catch (error) {
    console.warn("went_filter_marks_failed", { message: String(error) });
    const t = await getTranslations("live");
    return { rows, note: t("wentFailed") };
  }
}
