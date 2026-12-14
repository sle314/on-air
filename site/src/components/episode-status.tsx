import { Badge } from "@/components/ui/badge";
import type { EpisodeSummary } from "@/db/queries/episodes";
import { getMessages } from "@/i18n";

export function EpisodeStatus({
  episode,
}: {
  episode: Pick<EpisodeSummary, "analysed" | "incomplete">;
}) {
  const messages = getMessages().episode;
  if (!episode.analysed) return <Badge variant="outline">{messages.notAnalysed}</Badge>;
  if (episode.incomplete) return <Badge variant="secondary">{messages.incomplete}</Badge>;
  return null;
}
