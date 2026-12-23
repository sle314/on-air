import { permanentRedirect } from "next/navigation";
import { liveParams } from "@/routes/params";
import { artistPath, decoded } from "@/shared/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = liveParams;

/** A band's concerts are on its artist's page now. */
export default async function LivePage({ params }: Props) {
  permanentRedirect(artistPath(decoded((await params).ref)));
}
