import { useState, useSyncExternalStore } from "react";
import { signInHere } from "@/account/use-signed-in";
import { markedConcerts } from "@/marks/marked-concerts";

// Prerendered for everyone, so the server draws the signed-out page.
const onServer = () => "signed-out" as const;
const hidden = () => "hidden" as const;

export function useConcertMark(eventId: number) {
  const phase = useSyncExternalStore(markedConcerts.subscribe, markedConcerts.phase, onServer);
  const state = useSyncExternalStore(
    markedConcerts.subscribe,
    () => markedConcerts.stateOf(eventId),
    hidden,
  );
  const [failed, setFailed] = useState(false);
  // A failed load is told until the visitor tries again; marking repeats safely.
  const [tried, setTried] = useState(false);

  return {
    signedOut: phase === "signed-out",
    marked: state === "marked",
    checking: state === "checking",
    failed: failed || (phase === "failed" && !tried),
    signIn: async () => {
      setFailed(false);
      await signInHere().catch(() => setFailed(true));
    },
    toggle: async () => {
      setTried(true);
      setFailed(false);
      const outcome = await markedConcerts.toggle(eventId);
      setFailed(outcome === "failed" || outcome === "refused");
    },
  };
}
