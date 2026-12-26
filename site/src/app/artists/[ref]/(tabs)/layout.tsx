import { type ReactNode, Suspense } from "react";
import { ArtistHeader } from "@/artist/artist-header";
import { artistParams } from "@/routes/params";
import { DetailPage } from "@/shared/detail-page";
import { ShowHeaderLoading } from "@/show/show-header";

interface Props {
  params: Promise<{ ref: string }>;
  children: ReactNode;
}

export const generateStaticParams = artistParams;

// The header stays while the tabs below it change, as a show's does.
export default function ArtistLayout({ params, children }: Props) {
  return (
    <DetailPage tabbed>
      <Suspense fallback={<ShowHeaderLoading />}>
        <ArtistHeader params={params} />
      </Suspense>
      {children}
    </DetailPage>
  );
}
