"use server";

import { currentPerson } from "@/account/session";
import { signInSettings } from "@/account/sign-in-settings";
import { isMarked, markConcert, unmarkConcert } from "@/marks/marks";
import { marksDatabase } from "@/marks/marks-database";

/** Whether the signed-in visitor marked this concert; null when no one is signed in. The
 * visitor is always the session's, never anything the page sends. */
export async function concertMark(eventId: number): Promise<boolean | null> {
  const signedIn = await signedInVisitor(eventId);
  if (!signedIn) return null;
  return isMarked(signedIn.db, signedIn.person, eventId);
}

/** Marks or unmarks the concert; returns whether it is marked now, or null when signed out. */
export async function setConcertMark(eventId: number, marked: boolean): Promise<boolean | null> {
  const signedIn = await signedInVisitor(eventId);
  if (!signedIn) return null;
  if (marked === true) return markConcert(signedIn.db, signedIn.person, eventId);
  await unmarkConcert(signedIn.db, signedIn.person, eventId);
  return false;
}

async function signedInVisitor(eventId: number) {
  const settings = signInSettings();
  if (!settings || !Number.isSafeInteger(eventId) || eventId < 1) return null;
  const person = await currentPerson();
  return person ? { person, db: marksDatabase(settings.marksUrl) } : null;
}
