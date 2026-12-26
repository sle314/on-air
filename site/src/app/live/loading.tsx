import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";

export default function Loading() {
  return (
    <LoadingPage layout="list">
      <SkeletonGrid variant="line" width="title" />
      <SkeletonGrid variant="line" width="details" />
      <SkeletonGrid rows={3} cols={3} variant="line" />
      <SkeletonGrid rows={8} variant="line" />
    </LoadingPage>
  );
}
