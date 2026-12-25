import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage layout="list">
      <SkeletonGrid variant="line" width="title" />
      <SkeletonGrid variant="line" width="details" />
      <SkeletonGrid variant="line" width="tabs" />
      <SkeletonGrid rows={2} cols={4} />
    </LoadingPage>
  );
}
