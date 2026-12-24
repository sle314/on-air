import { useEffect, useId, useSyncExternalStore } from "react";
import { markedConcerts } from "@/marks/marked-concerts";

const onServer = () => "signed-out" as const;

// The lists of concerts on the page, in the order they came: only the first tells the error,
// so a page of several lists, or a list opened inside a row, says it once.
const lists: string[] = [];
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};
const watchLists = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const noneOnServer = () => undefined;

export function useMarksLoadError() {
  const id = useId();
  const phase = useSyncExternalStore(markedConcerts.subscribe, markedConcerts.phase, onServer);
  const first = useSyncExternalStore(watchLists, () => lists[0], noneOnServer);
  useEffect(() => {
    lists.push(id);
    changed();
    return () => {
      lists.splice(lists.indexOf(id), 1);
      changed();
    };
  }, [id]);
  return { failed: phase === "failed" && first === id };
}
