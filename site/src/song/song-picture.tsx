import { ArtistPhoto } from "@/artist/artist-photo";
import type { ArtistPhoto as Photo } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";

/** A song page's cover, or else its artist's photo, credited as its licence asks. */
export function SongPicture({ cover, photo }: { cover: string | null; photo: Photo | null }) {
  return photo ? (
    <ArtistPhoto photo={photo} name="" />
  ) : (
    <Artwork src={cover} alt="" sizes="160px" placement="pageHeader" />
  );
}
