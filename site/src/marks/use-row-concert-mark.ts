import { markButtonView } from "@/marks/mark-button.helpers";
import { markedConcerts } from "@/marks/marked-concerts";
import { markError } from "@/marks/row-concert-mark.helpers";
import { useMarkToggle } from "@/marks/use-mark-toggle";
import { useRowRemoval } from "@/marks/use-row-removal";

export function useRowMark(eventId: number, label: string) {
  const { state, phase, error, toggle } = useMarkToggle(markedConcerts, eventId, markError);
  return { ...markButtonView(state, phase), label, error, toggle };
}

export function useRowUnmark(eventId: number) {
  const { busy, error, remove } = useRowRemoval(async () =>
    markError(await markedConcerts.unmark(eventId)),
  );
  return { busy, error, unmark: remove };
}
