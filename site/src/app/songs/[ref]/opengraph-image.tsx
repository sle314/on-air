import { notFound } from "next/navigation";
import { PREVIEW_SIZE } from "@/seo/preview.helpers";
import { previewImage } from "@/seo/preview-image";
import { fromSlug } from "@/shared/ref";
import { getSong, songBySlug, songEpisodes } from "@/song/queries";
import { songPreview } from "@/song/song-seo";

export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default async function SongPreview({ params }: { params: Promise<{ ref: string }> }) {
  const song = await fromSlug(params, songBySlug, getSong);
  if (!song) notFound();
  return previewImage(await songPreview(song, await songEpisodes(song.recording)));
}
