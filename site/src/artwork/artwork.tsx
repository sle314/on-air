import { type ArtworkPlacement, artworkView } from "@/artwork/artwork.helpers";
import { ArtworkFrame, ArtworkImage, ArtworkPlaceholder } from "@/artwork/artwork.style";

/** Square artwork over a quiet placeholder, which shows when there is none or it fails to load. */
export function Artwork({
  src,
  alt,
  sizes,
  placement,
  portrait = false,
  logo = false,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  placement: ArtworkPlacement;
  /** A photo of a person or band: its placeholder is a person, not a record. */
  portrait?: boolean;
  /** A band's logo: drawn whole on a plain backdrop, as it may be drawn on nothing. */
  logo?: boolean;
}) {
  const view = artworkView(src, placement);
  return (
    <ArtworkFrame placement={placement} portrait={portrait && !logo} logo={logo}>
      <ArtworkPlaceholder portrait={portrait} />
      {view.image && (
        // Image hosts needn't learn which page of the archive someone is reading.
        <ArtworkImage
          logo={logo}
          src={view.image}
          alt={alt}
          fill
          sizes={sizes}
          loading={view.loading}
          fetchPriority={view.fetchPriority}
          referrerPolicy="no-referrer"
        />
      )}
    </ArtworkFrame>
  );
}
