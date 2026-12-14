import Link from "next/link";
import { Artwork } from "@/components/artwork";
import { EpisodeStatus } from "@/components/episode-status";
import type { EpisodeSummary } from "@/db/queries/episodes";
import { airDate } from "@/i18n/format";
import { episodePath } from "@/lib/urls";

export function EpisodeGrid({ episodes }: { episodes: EpisodeSummary[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {episodes.map((episode) => (
        <li key={episode.id}>
          <Link href={episodePath(episode.id, episode.airDate)} className="group block space-y-2">
            <Artwork
              src={episode.imageUrl}
              alt=""
              sizes="(min-width: 640px) 25vw, 50vw"
              className="transition-opacity group-hover:opacity-90"
            />
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium">{airDate(episode.airDate)}</span>
              <EpisodeStatus episode={episode} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
