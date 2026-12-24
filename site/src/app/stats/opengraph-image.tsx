import { PREVIEW_SIZE } from "@/seo/preview.helpers";
import { previewImage } from "@/seo/preview-image";
import { statsPreview } from "@/stats/stats-metadata";

export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default async function StatsPreview() {
  return previewImage(await statsPreview());
}
