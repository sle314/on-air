import type { ArtistPhoto } from "@/artist/queries";
import { hostName, webUrl } from "@/shared/urls";

interface PhotoCredit {
  key: "artist.photoBy" | "artist.photoFrom" | "artist.photo";
  host: string;
  /** Empty when the photo names none, for messages that leave it out. */
  author: string;
}

/** How to credit a photo: by its author, else by the site it's from, else plainly when its
 * page address is unusable and names no site. */
export function photoCredit(photo: Pick<ArtistPhoto, "author" | "pageUrl">): PhotoCredit {
  const page = webUrl(photo.pageUrl);
  const host = page ? hostName(page) : "";
  const author = photo.author ?? "";
  if (author) return { key: "artist.photoBy", host, author };
  return { key: host ? "artist.photoFrom" : "artist.photo", host, author };
}
