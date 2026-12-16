import type { MetadataRoute } from "next";
import { absolute } from "@/seo/metadata";

export default function robots(): MetadataRoute.Robots {
  const sitemap = absolute("/sitemap.xml");
  return {
    // Search results and the API are endless variations of pages already listed.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/search"] },
    ...(sitemap ? { sitemap } : {}),
  };
}
