import { type ReactNode, Suspense } from "react";
import { showParams } from "@/routes/params";
import { DetailPage } from "@/shared/detail-page";
import { ShowHeader, ShowHeaderLoading } from "@/show/show-header";

interface Props {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export const generateStaticParams = showParams;

// The header reads the URL inside its own boundary, so every show's tabs share one prefetched shell.
export default function ShowLayout({ params, children }: Props) {
  return (
    <DetailPage tabbed>
      <Suspense fallback={<ShowHeaderLoading />}>
        <ShowHeader params={params} />
      </Suspense>
      {children}
    </DetailPage>
  );
}
