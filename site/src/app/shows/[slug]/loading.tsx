import { LoadingPage } from "@/components/loading-page";
import { SkeletonGrid } from "@/components/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage className="space-y-10">
      <div className="flex items-end gap-6">
        <SkeletonGrid className="w-40" />
        <SkeletonGrid rows={2} variant="line" className="w-64" />
      </div>
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <SkeletonGrid rows={8} variant="line" />
        <SkeletonGrid rows={8} variant="line" />
      </div>
      <SkeletonGrid cols={4} />
    </LoadingPage>
  );
}
