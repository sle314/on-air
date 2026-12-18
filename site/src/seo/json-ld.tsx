import { scriptJson } from "@/seo/json-ld.helpers";

/** Structured data about the page for search engines, as schema.org JSON-LD. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON with "<" escaped, so names from the database can't close the script
      dangerouslySetInnerHTML={{ __html: scriptJson(data) }}
    />
  );
}
