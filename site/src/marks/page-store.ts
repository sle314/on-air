import { hasSignedInHint } from "@/account/signed-in-hint";
import {
  createMarkedSet,
  forgetOnSignOut,
  type MarkSource,
  reloadOnRestore,
} from "@/marks/marked-store";
import { signedOutEverywhere } from "@/marks/signed-out";

/** A page-wide store of one kind of the visitor's marks: loaded only with the signed-in hint,
 * forgotten everywhere on a sign-out, reloaded when the browser restores the page. */
export function createPageStore<K extends string | number>(
  source: Pick<MarkSource<K>, "load" | "set">,
) {
  const store = createMarkedSet<K>({
    ...source,
    hasHint: () => hasSignedInHint(document.cookie),
    signedOut: signedOutEverywhere,
  });
  forgetOnSignOut(store);
  reloadOnRestore(store);
  return store;
}

export type PageStore<K extends string | number> = ReturnType<typeof createPageStore<K>>;
