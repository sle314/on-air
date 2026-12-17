import { DetailLoadingHeader } from "@/loading/detail-loading.style";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

/** The placeholder of a page with artwork, a heading and a list below. */
export function DetailLoading({ rows }: { rows: number }) {
  return (
    <LoadingPage layout="detail">
      <DetailLoadingHeader>
        <SkeletonGrid width="artwork" />
        <SkeletonGrid rows={3} variant="line" width="details" />
      </DetailLoadingHeader>
      <SkeletonGrid rows={rows} variant="line" />
    </LoadingPage>
  );
}
