import type { MetadataRoute } from "next";
import { sitemapIds, sitemapPart } from "@/seo/sitemaps";

export async function generateSitemaps() {
  return sitemapIds();
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  return sitemapPart(await id);
}
