import { useEffect, useId, useSyncExternalStore } from "react";
import type { MarkPhase } from "@/marks/marked-store";

/** A page-wide store of marks, as a load error watches it. */
interface Watched {
  subscribe(listener: () => void): () => void;
  phase(): MarkPhase;
}

// Per store, the places on the page that load it, in the order they came: only the first
// tells the error, so a page of several lists, or a list opened inside a row, says it once.
interface Places {
  ids: string[];
  subscribe(listener: () => void): () => void;
  changed(): void;
}
const placesOf = new WeakMap<Watched, Places>();

function places(store: Watched): Places {
  const found = placesOf.get(store);
  if (found) return found;
  const listeners = new Set<() => void>();
  const made: Places = {
    ids: [],
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changed: () => {
      for (const listener of listeners) listener();
    },
  };
  placesOf.set(store, made);
  return made;
}

const onServer = () => "signed-out" as const;
const noneOnServer = () => undefined;

/** Whether this place should say the store's load failed: the first of it on the page. */
export function useLoadError(store: Watched): boolean {
  const id = useId();
  const own = places(store);
  const phase = useSyncExternalStore(store.subscribe, store.phase, onServer);
  const first = useSyncExternalStore(own.subscribe, () => own.ids[0], noneOnServer);
  useEffect(() => {
    own.ids.push(id);
    own.changed();
    return () => {
      own.ids.splice(own.ids.indexOf(id), 1);
      own.changed();
    };
  }, [id, own]);
  return phase === "failed" && first === id;
}
