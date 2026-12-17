import type { ReactNode } from "react";
import type { ArtistPhoto as Photo } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { OutLink } from "@/shared/out-link";
import { hostName, webUrl } from "@/shared/urls";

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
      <Artwork src={photo.url} alt={name} sizes="160px" placement="pageHeaderFigure" />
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

export interface PhotoCredit {
  key: "artist.photoBy" | "artist.photoFrom" | "artist.photo";
  host: string;
}

/** How to credit a photo: by its author, else by the site it's from, else plainly when its
 * page address is unusable and names no site. */
export function photoCredit(photo: Pick<Photo, "author" | "pageUrl">): PhotoCredit {
  const page = webUrl(photo.pageUrl);
  const host = page ? hostName(page) : "";
  if (photo.author) return { key: "artist.photoBy", host };
  return { key: host ? "artist.photoFrom" : "artist.photo", host };
}
