import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { ListColumns } from "@/shared/list-page";

export default function Loading() {
  return (
    <LoadingPage layout="search">
      <SkeletonGrid variant="line" width="longTitle" />
      <ListColumns>
        <SkeletonGrid rows={6} variant="line" />
        <SkeletonGrid rows={6} variant="line" />
      </ListColumns>
    </LoadingPage>
  );
}
