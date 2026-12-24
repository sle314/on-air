"use server";

import { headers } from "next/headers";
import { siteAuth } from "@/account/auth";
import { currentPerson } from "@/account/session";
import { signInSettings } from "@/account/sign-in-settings";
import { deleteMarks, isMarked, markConcert, unmarkConcert } from "@/marks/marks";
import { marksDatabase } from "@/marks/marks-database";

/** Whether the signed-in visitor marked this concert; null when no one is signed in. The
 * visitor is always the session's, never anything the page sends. */
export async function concertMark(eventId: number): Promise<boolean | null> {
  const signedIn = isEventId(eventId) && (await signedInVisitor());
  if (!signedIn) return null;
  return isMarked(signedIn.db, signedIn.person, eventId);
}

/** Marks or unmarks the concert; returns whether it is marked now, or null when signed out. */
export async function setConcertMark(eventId: number, marked: boolean): Promise<boolean | null> {
  const signedIn = isEventId(eventId) && (await signedInVisitor());
  if (!signedIn) return null;
  if (marked === true) return markConcert(signedIn.db, signedIn.person, eventId);
  await unmarkConcert(signedIn.db, signedIn.person, eventId);
  return false;
}

/** Deletes every mark the signed-in visitor made, all the site keeps of them, and signs them
 * out; "signed-out" when the session had already gone, so nothing could be deleted. */
export async function deleteMyAccount(): Promise<"deleted" | "signed-out"> {
  const signedIn = await signedInVisitor();
  const auth = siteAuth();
  if (!signedIn || !auth) return "signed-out";
  await deleteMarks(signedIn.db, signedIn.person);
  await auth.api.signOut({ headers: await headers() });
  return "deleted";
}

// Server actions take whatever a request sends, whatever their types say.
const isEventId = (eventId: unknown): eventId is number =>
  Number.isSafeInteger(eventId) && (eventId as number) > 0;

async function signedInVisitor() {
  const settings = signInSettings();
  const person = settings && (await currentPerson());
  return settings && person ? { person, db: marksDatabase(settings.marksUrl) } : null;
}
