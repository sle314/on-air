import { getTranslations } from "next-intl/server";
import { photoCredit } from "@/artist/artist-photo.helpers";
import { PhotoCaption, PhotoFigure } from "@/artist/artist-photo.style";
import type { ArtistPhoto as Photo } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { OutLink } from "@/shared/out-link";

/** The photo with its credit under it, which its licence asks for. */
export async function ArtistPhoto({ photo, name }: { photo: Photo; name: string }) {
  const t = await getTranslations();
  const credit = photoCredit(photo);
  return (
    <PhotoFigure>
      <Artwork
        src={photo.url}
        alt={name}
        sizes="160px"
        logo={photo.logo}
        placement="pageHeaderFigure"
      />
      <PhotoCaption>
        {t.rich(credit.key, {
          author: credit.author,
          host: credit.host,
          link: (chunks) => <OutLink href={photo.pageUrl}>{chunks}</OutLink>,
        })}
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
