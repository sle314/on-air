import { getTranslations } from "next-intl/server";
import type { PreviewFacts } from "@/seo/preview.helpers";
import type { ShowSummary } from "./queries";

export async function showPreview(show: ShowSummary): Promise<PreviewFacts> {
  const t = await getTranslations();
  return {
    kicker: t("preview.show"),
    title: show.name,
    figures: [t("units.episodes", { count: show.analysed })],
    image: show.imageUrl,
  };
}
