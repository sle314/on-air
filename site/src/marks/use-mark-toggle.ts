import { useState, useSyncExternalStore } from "react";
import { hiddenOnServer, type MarkOutcome, signedOutOnServer } from "@/marks/marked-store";
import type { PageStore } from "@/marks/page-store";

/** What a mark or star knows of one key of its store, and the way to change it; `toError`
 * says what a change that didn't go through should tell. */
export function useMarkToggle<K extends string | number, E>(
  store: PageStore<K>,
  key: K,
  toError: (outcome: MarkOutcome) => E | null,
) {
  const state = useSyncExternalStore(store.subscribe, () => store.stateOf(key), hiddenOnServer);
  const phase = useSyncExternalStore(store.subscribe, store.phase, signedOutOnServer);
  const [error, setError] = useState<E | null>(null);
  return {
    state,
    phase,
    error,
    toggle: async () => {
      setError(null);
      setError(toError(await store.toggle(key)));
    },
  };
}
