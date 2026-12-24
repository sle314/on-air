import { notFound } from "next/navigation";
import { episodePreview } from "@/episode/episode-seo";
import { getEpisode, tracklist } from "@/episode/queries";
import { PREVIEW_SIZE } from "@/seo/preview.helpers";
import { previewImage } from "@/seo/preview-image";
import { fromRef } from "@/shared/ref";

export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default async function EpisodePreview({ params }: { params: Promise<{ ref: string }> }) {
  const episode = await fromRef(params, getEpisode);
  if (!episode) notFound();
  const songs = episode.analysed ? await tracklist(episode.id) : [];
  return previewImage(await episodePreview(episode, songs));
}
