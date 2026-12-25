import type { MarkPhase, MarkState } from "@/marks/marked-store";

/** A mark or star button from the visitor's marks: shown once they are known to be signed in
 * and their marks came, disabled while they load. Had they failed to come, every button would
 * look unpressed, so none is shown. */
export function markButtonView(state: MarkState, phase: MarkPhase) {
  return {
    shown: state !== "hidden" && phase !== "failed",
    pressed: state === "marked",
    busy: state === "checking",
    hint: markHint(state === "marked"),
  };
}

/** A key both the `favorites` and `marks` messages have. */
export function markHint(marked: boolean) {
  return marked ? ("removeHint" as const) : ("addHint" as const);
}
