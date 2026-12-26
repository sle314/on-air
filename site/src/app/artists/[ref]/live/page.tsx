import { permanentRedirect } from "next/navigation";
import { liveParams } from "@/routes/params";
import { artistConcertsPath, decoded } from "@/shared/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = liveParams;

/** A band's concerts are on its artist's Concerts tab now. */
export default async function LivePage({ params }: Props) {
  permanentRedirect(artistConcertsPath(decoded((await params).ref)));
}
