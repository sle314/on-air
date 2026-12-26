import { permanentRedirect } from "next/navigation";
import { bandSongParams } from "@/routes/params";
import { bandSongPath, decoded } from "@/shared/urls";

interface Props {
  params: Promise<{ ref: string; song: string }>;
}

export const generateStaticParams = bandSongParams;

/** A song's page under its band moved to the song's own page, open at that band. */
export default async function BandSongPage({ params }: Props) {
  const { ref, song } = await params;
  permanentRedirect(bandSongPath(decoded(ref), decoded(song)));
}
