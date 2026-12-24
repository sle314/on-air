import { markButtonView } from "@/marks/mark-button.helpers";
import type { MarkOutcome, MarkPhase, MarkState } from "@/marks/marked-store";

/** A row's mark; when the marks failed to come the list says why, and the next page tries
 * again. */
export function rowConcertMarkView(state: MarkState, phase: MarkPhase, label: string) {
  return { ...markButtonView(state, phase), label };
}

/** What a row says when a change didn't go through, as a `marks` message. */
export function markError(outcome: MarkOutcome): "failed" | "signedOut" | null {
  if (outcome === "signed-out") return "signedOut";
  return outcome === "saved" ? null : "failed";
}
