import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { EpisodeSummary } from "@/db/queries/episodes";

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
