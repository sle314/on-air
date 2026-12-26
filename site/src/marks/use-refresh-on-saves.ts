import { useRefreshOn } from "@/marks/use-refresh-on";
import { VISITOR_STORES, type VisitorList } from "@/marks/visitor-stores";

export const useRefreshOnSaves = (of: VisitorList, focusIds: readonly string[]) =>
  useRefreshOn(VISITOR_STORES[of], focusIds);
