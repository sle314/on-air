import type { ReactNode } from "react";
import { PhotoCaption, PhotoFigure } from "@/artist/artist-photo.style";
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
    <PhotoFigure>
      <Artwork src={photo.url} alt={name} sizes="160px" placement="pageHeaderFigure" />
      <PhotoCaption>
        {credit}
        {photo.licence && (
          <>
            {", "}
            <OutLink href={photo.licenceUrl}>{photo.licence}</OutLink>
          </>
        )}
      </PhotoCaption>
    </PhotoFigure>
  );
}
