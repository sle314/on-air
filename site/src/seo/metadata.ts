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
}

/** A page's title, description, address and image, also as the cards that links shared on
 * social sites and chat apps show. */
export async function pageMetadata({
  title,
  description,
  path,
  image,
}: PageFacts): Promise<Metadata> {
  const t = await getTranslations("site");
  const shown = imageUrl(image ?? null);
  const images = shown ? [{ url: shown, alt: title }] : siteShareImages(t("name"));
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
