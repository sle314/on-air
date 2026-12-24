import { SIGNED_IN_HINT } from "@/account/signed-in-hint";
import { forgetEveryStore } from "@/marks/marked-store";

/** Once the server says no one is signed in: the page stops saying someone is, and every
 * store of marks forgets the visitor's. */
export function signedOutEverywhere(): void {
  document.cookie = `${SIGNED_IN_HINT}=; path=/; max-age=0`;
  forgetEveryStore();
}
