import { markedFavorites } from "@/favorites/marked-favorites";
import { markedConcerts } from "@/marks/marked-concerts";

/** The visitor's own lists the page keeps, by a name a server page can hand a client part. */
export const VISITOR_STORES = { marks: markedConcerts, favorites: markedFavorites } as const;

export type VisitorList = keyof typeof VISITOR_STORES;
