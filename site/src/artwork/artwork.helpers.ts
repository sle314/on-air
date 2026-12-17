import { imageUrl } from "@/shared/urls";

/** Where the artwork sits, which sets its size and how eagerly it loads. */
export type ArtworkPlacement =
  /** Beside a page's title, at a fixed size. */
  | "pageHeader"
  /** At the top of a page, filling a frame around it that sets its size. */
  | "pageHeaderFigure"
  /** One of a grid of links, fading a little under the pointer. */
  | "gridTile"
  /** Small, beside a list row's text; round for a person or band. */
  | "rowThumbnail";

/** A page header's artwork is the first thing seen, so it loads right away. */
export function artworkView(src: string | null, placement: ArtworkPlacement) {
  const first = placement === "pageHeader" || placement === "pageHeaderFigure";
  return {
    image: imageUrl(src),
    loading: first ? ("eager" as const) : ("lazy" as const),
    fetchPriority: first ? ("high" as const) : ("auto" as const),
  };
}
