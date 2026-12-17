import type { ReactNode } from "react";
import type { ArtistPhoto as Photo } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { OutLink } from "@/shared/out-link";

/** The photo with its credit under it, which its licence asks for. */
export function ArtistPhoto({
  photo,
  name,
  credit,
}: {
  photo: Photo;
  name: string;
  credit: ReactNode;
}) {
  return (
    <figure className="w-40 shrink-0 space-y-1">
      <Artwork src={photo.url} alt={name} sizes="160px" header />
      <figcaption className="text-xs text-muted-foreground">
        {credit}
        {photo.licence && (
          <>
            {", "}
            <OutLink href={photo.licenceUrl}>{photo.licence}</OutLink>
          </>
        )}
      </figcaption>
    </figure>
  );
}
