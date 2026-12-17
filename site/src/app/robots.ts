import type { MetadataRoute } from "next";
import { sitemapUrls } from "@/seo/sitemaps";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const sitemap = await sitemapUrls();
  return {
    // Search results and the API are endless variations of pages already listed.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/search"] },
    ...(sitemap.length > 0 ? { sitemap } : {}),
  };
}
