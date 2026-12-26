import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage>
      <SkeletonGrid rows={6} variant="line" />
    </LoadingPage>
  );
}
