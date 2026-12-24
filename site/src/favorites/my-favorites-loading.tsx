import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export function MyFavoritesLoading() {
  return (
    <LoadingPage layout="table">
      <SkeletonGrid rows={8} variant="line" />
    </LoadingPage>
  );
}
