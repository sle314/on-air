import { notFound } from "next/navigation";
import { artistHubOf } from "@/artist/artist-hub";
import { artistPreview } from "@/artist/artist-seo";
import { PREVIEW_SIZE } from "@/seo/preview.helpers";
import { previewImage } from "@/seo/preview-image";

export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default async function ArtistPreview({ params }: { params: Promise<{ ref: string }> }) {
  const hub = await artistHubOf(params);
  const facts = hub && (await artistPreview(hub.radio, hub.live));
  if (!facts) notFound();
  return previewImage(facts);
}
