import { markedConcerts } from "@/marks/marked-concerts";
import { useRefreshOn } from "@/marks/use-refresh-on";

export const useRefreshOnMarks = (focusIds: readonly string[]) =>
  useRefreshOn(markedConcerts, focusIds);
