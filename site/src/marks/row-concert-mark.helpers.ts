import type { MarkOutcome } from "@/marks/marked-store";

/** What a row says when a change didn't go through, as a `marks` message. */
export function markError(outcome: MarkOutcome): "failed" | "signedOut" | null {
  if (outcome === "signed-out") return "signedOut";
  return outcome === "saved" ? null : "failed";
}
