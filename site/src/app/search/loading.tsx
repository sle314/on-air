import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage layout="search">
      <SkeletonGrid variant="line" width="longTitle" />
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <SkeletonGrid rows={6} variant="line" />
        <SkeletonGrid rows={6} variant="line" />
      </div>
    </LoadingPage>
  );
}
