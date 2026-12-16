import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage className="space-y-6">
      <SkeletonGrid variant="line" className="w-40" />
      <SkeletonGrid rows={2} cols={4} />
    </LoadingPage>
  );
}
