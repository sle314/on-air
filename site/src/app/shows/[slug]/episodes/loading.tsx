import { LoadingPage } from "@/components/loading-page";
import { SkeletonGrid } from "@/components/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage>
      <SkeletonGrid rows={3} cols={4} />
    </LoadingPage>
  );
}
