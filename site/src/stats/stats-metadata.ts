import { getTranslations } from "next-intl/server";
import type { PreviewFacts } from "@/seo/preview.helpers";

/** The stats page's preview, the same for every show: an image route reads no address. */
export async function statsPreview(): Promise<PreviewFacts> {
  const t = await getTranslations();
  return { kicker: t("preview.stats"), title: t("site.description"), figures: [] };
}
