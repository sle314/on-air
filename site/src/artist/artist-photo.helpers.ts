import type { ArtistPhoto } from "@/artist/queries";
import { hostName, webUrl } from "@/shared/urls";

interface PhotoCredit {
  key: `artist.${"photo" | "logo"}${"By" | "From" | ""}`;
  host: string;
  /** Empty when the photo names none, for messages that leave it out. */
  author: string;
}

/** How to credit a photo or logo: by its author, else by the site it's from, else plainly when
 * its page address is unusable and names no site. */
export function photoCredit(
  photo: Pick<ArtistPhoto, "author" | "pageUrl"> & { logo?: boolean },
): PhotoCredit {
  const page = webUrl(photo.pageUrl);
  const host = page ? hostName(page) : "";
  const author = photo.author ?? "";
  const what = photo.logo ? "logo" : "photo";
  if (author) return { key: `artist.${what}By`, host, author };
  return { key: host ? `artist.${what}From` : `artist.${what}`, host, author };
}
