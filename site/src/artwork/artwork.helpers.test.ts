import { describe, expect, it } from "vitest";
import { artworkView } from "@/artwork/artwork.helpers";

const cover = "https://thumbnailer.mixcloud.com/41.jpg";

describe("artworkView", () => {
  it("loads a page header's artwork first, and the rest lazily", () => {
    const first = { image: cover, loading: "eager", fetchPriority: "high" };
    const later = { image: cover, loading: "lazy", fetchPriority: "auto" };
    expect(artworkView(cover, "pageHeader")).toEqual(first);
    expect(artworkView(cover, "pageHeaderFigure")).toEqual(first);
    expect(artworkView(cover, "gridTile")).toEqual(later);
    expect(artworkView(cover, "rowThumbnail")).toEqual(later);
  });

  it("shows no image when there is none or it isn't https", () => {
    expect(artworkView(null, "gridTile").image).toBeNull();
    expect(artworkView("http://thumbnailer.mixcloud.com/41.jpg", "gridTile").image).toBeNull();
  });
});
