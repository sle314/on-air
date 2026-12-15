import { type ReactNode, Suspense } from "react";
import { ShowHeader, ShowHeaderLoading } from "@/components/show-header";
import { showParams } from "@/db/queries/shows";

interface Props {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export const generateStaticParams = showParams;

// The header reads the URL inside its own boundary, so every show's tabs share one prefetched shell.
export default function ShowLayout({ params, children }: Props) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<ShowHeaderLoading />}>
        <ShowHeader params={params} />
      </Suspense>
      {children}
    </div>
  );
}
