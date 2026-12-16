import { useTranslations } from "next-intl";
import type { EpisodeSummary } from "@/episode/queries";
import { Badge } from "@/shared/ui/badge";

export function EpisodeStatus({
  episode,
}: {
  episode: Pick<EpisodeSummary, "analysed" | "incomplete">;
}) {
  const t = useTranslations("episode");
  if (!episode.analysed) return <Badge variant="outline">{t("notAnalysed")}</Badge>;
  if (episode.incomplete) return <Badge variant="secondary">{t("incomplete")}</Badge>;
  return null;
}
