import type { MarkOutcome, MarkPhase, MarkState } from "@/marks/marked-store";

/** A row's mark from the page's marks: shown only once the visitor is known to be signed in and
 * their marks came, disabled while they load. Had they failed to come, every concert would look
 * unmarked, so none is shown and the list says why; the next page tries again. */
export function rowConcertMarkView(state: MarkState, phase: MarkPhase, label: string) {
  return {
    shown: state !== "hidden" && phase !== "failed",
    pressed: state === "marked",
    busy: state === "checking",
    label,
  };
}

/** What a row says when a change didn't go through, as a `marks` message. */
export function markError(outcome: MarkOutcome): "failed" | "signedOut" | null {
  if (outcome === "signed-out") return "signedOut";
  return outcome === "saved" ? null : "failed";
}
