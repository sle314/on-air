import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

/** The placeholder of a page with artwork, a heading and a list below. */
export function DetailLoading({ rows }: { rows: number }) {
  return (
    <LoadingPage className="space-y-10">
      <div className="flex items-end gap-6">
        <SkeletonGrid className="w-40" />
        <SkeletonGrid rows={3} variant="line" className="w-72" />
      </div>
      <SkeletonGrid rows={rows} variant="line" />
    </LoadingPage>
  );
}
