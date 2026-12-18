import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { ListColumns } from "@/shared/list-page";

export default function Loading() {
  return (
    <LoadingPage layout="detail">
      <ListColumns>
        <SkeletonGrid rows={8} variant="line" />
        <SkeletonGrid rows={8} variant="line" />
      </ListColumns>
      <SkeletonGrid rows={8} variant="line" />
    </LoadingPage>
  );
}
