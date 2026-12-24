"use server";

import { headers } from "next/headers";
import { siteAuth } from "@/account/auth";
import { isEventId } from "@/marks/action-input";
import { markConcert, markedEventIds, unmarkConcert } from "@/marks/marks";
import { signedInVisitor } from "@/marks/signed-in-visitor";
import { deleteVisitorData } from "@/marks/visitor-data";

/** The concerts the signed-in visitor marked; null when no one is signed in. */
export async function markedConcerts(): Promise<number[] | null> {
  const signedIn = await signedInVisitor();
  if (!signedIn) return null;
  return markedEventIds(signedIn.db, signedIn.person);
}

/** Marks or unmarks the concert; returns whether it is marked now, or null when signed out.
 * Throws on what no page of the site sends, so a caller says it failed, not that it signed out. */
export async function setConcertMark(eventId: number, marked: boolean): Promise<boolean | null> {
  if (!isEventId(eventId) || typeof marked !== "boolean") throw new Error("invalid_concert_mark");
  const signedIn = await signedInVisitor();
  if (!signedIn) return null;
  if (marked) return markConcert(signedIn.db, signedIn.person, eventId);
  await unmarkConcert(signedIn.db, signedIn.person, eventId);
  return false;
}

/** Deletes every mark and favorite the signed-in visitor made, all the site keeps of them, and
 * signs them out; "signed-out" when the session had already gone, so nothing could be deleted. */
export async function deleteMyAccount(): Promise<"deleted" | "signed-out"> {
  const signedIn = await signedInVisitor();
  const auth = siteAuth();
  if (!signedIn || !auth) return "signed-out";
  await deleteVisitorData(signedIn.db, signedIn.person);
  await auth.api.signOut({ headers: await headers() });
  return "deleted";
}
