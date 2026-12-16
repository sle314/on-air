import type { ReactNode } from "react";
import { Artwork } from "@/components/artwork";
import type { ArtistPhoto as Photo } from "@/db/queries/artists";
import { webUrl } from "@/lib/urls";

/** The photo with its credit under it, which its licence asks for. */
export function OutLink({ href, children }: { href: string | null; children: ReactNode }) {
  const safe = href ? webUrl(href) : undefined;
  if (!safe) return children;
  return (
    <a href={safe} className="hover:underline" rel="noopener noreferrer" target="_blank">
      {children}
    </a>
  );
}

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
