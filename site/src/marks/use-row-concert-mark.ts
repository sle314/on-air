import { useState, useSyncExternalStore } from "react";
import { markedConcerts } from "@/marks/marked-concerts";
import { markError, rowConcertMarkView } from "@/marks/row-concert-mark.helpers";

// Rows are prerendered for everyone: the server draws no mark.
const onServer = () => "hidden" as const;
const signedOutOnServer = () => "signed-out" as const;

export function useRowMark(eventId: number, label: string) {
  const state = useSyncExternalStore(
    markedConcerts.subscribe,
    () => markedConcerts.stateOf(eventId),
    onServer,
  );
  const phase = useSyncExternalStore(
    markedConcerts.subscribe,
    markedConcerts.phase,
    signedOutOnServer,
  );
  const [error, setError] = useState<ReturnType<typeof markError>>(null);
  return {
    ...rowConcertMarkView(state, phase, label),
    error,
    toggle: async () => {
      setError(null);
      setError(markError(await markedConcerts.toggle(eventId)));
    },
  };
}
