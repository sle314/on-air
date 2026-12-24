import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export function MyConcertsLoading() {
  return (
    <LoadingPage layout="table">
      <SkeletonGrid rows={2} variant="line" width="controls" />
      <SkeletonGrid rows={8} variant="line" />
    </LoadingPage>
  );
}
