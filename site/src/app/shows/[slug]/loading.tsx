import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage className="space-y-10">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <SkeletonGrid rows={8} variant="line" />
        <SkeletonGrid rows={8} variant="line" />
      </div>
      <SkeletonGrid rows={8} variant="line" />
    </LoadingPage>
  );
}
