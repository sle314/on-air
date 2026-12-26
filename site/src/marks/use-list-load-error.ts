import { useLoadError } from "@/marks/use-load-error";
import { VISITOR_STORES, type VisitorList } from "@/marks/visitor-stores";

const MESSAGES = {
  marks: "marks.loadFailed",
  favorites: "favorites.listLoadFailed",
} as const;

export function useListLoadError(of: VisitorList) {
  return { failed: useLoadError(VISITOR_STORES[of]), message: MESSAGES[of] };
}
