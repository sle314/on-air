import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { siteShareImages } from "@/seo/share-image";
import { canonical, metadataBase } from "@/shared/canonical";
import { imageUrl } from "@/shared/urls";

export interface PageFacts {
  title: string;
  description: string;
  path: string;
  /** A cover or photo of what the page is about; pages without one share the site's own. */
  image?: string | null;
  /** The page has its own drawn preview (an opengraph-image route), which the card then uses. */
  drawn?: boolean;
}

/** A page's title, description, address and image, also as the cards that links shared on
 * social sites and chat apps show. */
export async function pageMetadata({
  title,
  description,
  path,
  image,
  drawn = false,
}: PageFacts): Promise<Metadata> {
  const t = await getTranslations("site");
  const shown = imageUrl(image ?? null);
  const images = shown ? [{ url: shown, alt: title }] : siteShareImages(t("name"));
  if (drawn) {
    // Any images key, even an empty one, would hide the drawn preview; X falls back to
    // Open Graph's when the card names none.
    return {
      title,
      description,
      alternates: canonical(path),
      openGraph: {
        title,
        description,
        siteName: t("name"),
        type: "website",
        url: metadataBase ? path : undefined,
      },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  return {
    title,
    description,
    alternates: canonical(path),
    openGraph: {
      title,
      description,
      siteName: t("name"),
      type: "website",
      url: metadataBase ? path : undefined,
      images,
    },
    // Covers and photos are square, which the small card shows whole; the site's is wide.
    twitter: { card: shown ? "summary" : "summary_large_image", title, description, images },
  };
}

/** A path as a full address, once the site knows its own. */
export const absolute = (path: string) =>
  metadataBase ? new URL(path, metadataBase).href : undefined;
