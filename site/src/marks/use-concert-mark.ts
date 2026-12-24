import { useEffect, useState } from "react";
import { signInHere, useSignedIn } from "@/account/use-signed-in";
import { concertMark, setConcertMark } from "@/marks/actions";

type MarkState = "checking" | "marked" | "unmarked" | "signed-out";

export function useConcertMark(eventId: number) {
  const signedIn = useSignedIn();
  const [state, setState] = useState<MarkState>("checking");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    concertMark(eventId).then(
      (marked) => current && setState(stateOf(marked)),
      () => {
        if (!current) return;
        // Marking is safe to repeat, so the button stays usable and answers with the truth.
        setState("unmarked");
        setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [signedIn, eventId]);

  const shown: MarkState = signedIn ? state : "signed-out";
  return {
    signedOut: shown === "signed-out",
    marked: shown === "marked",
    checking: shown === "checking",
    failed,
    signIn: async () => {
      setFailed(false);
      await signInHere().catch(() => setFailed(true));
    },
    toggle: async () => {
      const before = shown;
      setFailed(false);
      setState(before === "marked" ? "unmarked" : "marked");
      try {
        const now = await setConcertMark(eventId, before !== "marked");
        setState(stateOf(now));
        // Refused, as when a visitor has marked as many concerts as one may.
        if (before !== "marked" && now === false) setFailed(true);
      } catch {
        setState(before);
        setFailed(true);
      }
    },
  };
}

function stateOf(marked: boolean | null): MarkState {
  if (marked === null) return "signed-out";
  return marked ? "marked" : "unmarked";
}
