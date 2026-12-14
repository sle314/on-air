import { LoadingPage } from "@/components/loading-page";
import { SkeletonGrid } from "@/components/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage className="space-y-6">
      <SkeletonGrid rows={2} variant="line" className="w-56" />
      <SkeletonGrid rows={3} cols={4} />
    </LoadingPage>
  );
}
