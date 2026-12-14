import { LoadingPage } from "@/components/loading-page";
import { SkeletonGrid } from "@/components/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage className="space-y-8">
      <SkeletonGrid variant="line" className="w-64" />
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <SkeletonGrid rows={6} variant="line" />
        <SkeletonGrid rows={6} variant="line" />
      </div>
    </LoadingPage>
  );
}
