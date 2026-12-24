import { markedConcerts } from "@/marks/marked-concerts";
import { useLoadError } from "@/marks/use-load-error";

export function useMarksLoadError() {
  return { failed: useLoadError(markedConcerts) };
}
