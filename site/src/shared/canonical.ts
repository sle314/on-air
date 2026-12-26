import type { Metadata } from "next";

const siteUrl = process.env.SITE_URL;

/** The site's public address, which canonical links need; without it Next would fill in its own
 * host (localhost, or a preview deployment's). */
export const metadataBase = siteUrl ? new URL(siteUrl) : undefined;

/** What the root layout hands Next to resolve share images by: the dev server's own address
 * when there is no public one, rather than Next guessing it and warning on every page. */
export const imageBase =
  metadataBase ??
  (process.env.NODE_ENV === "development"
    ? new URL(`http://localhost:${process.env.PORT ?? 3000}`)
    : undefined);

/** Marks one of the several ids and slugs that reach a page as its address, once the site has one. */
export function canonical(path: string): Metadata["alternates"] {
  return metadataBase ? { canonical: path } : undefined;
}
