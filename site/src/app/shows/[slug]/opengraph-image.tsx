import { notFound } from "next/navigation";
import { PREVIEW_SIZE } from "@/seo/preview.helpers";
import { previewImage } from "@/seo/preview-image";
import { showFromParams } from "@/show/from-params";
import { showPreview } from "@/show/show-seo";

export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default async function ShowPreview({ params }: { params: Promise<{ slug: string }> }) {
  const show = await showFromParams(params);
  if (!show) notFound();
  return previewImage(await showPreview(show));
}
