import { skeletonGridView } from "@/loading/skeleton-grid.helpers";
import {
  SkeletonCell,
  SkeletonGridBox,
  type SkeletonShape,
  type SkeletonWidth,
} from "@/loading/skeleton-grid.style";

export interface SkeletonGridProps {
  rows?: number;
  cols?: number;
  variant?: SkeletonShape;
  width?: SkeletonWidth;
  noShrink?: boolean;
  paddedY?: boolean;
}

/** Stands in for a grid or list that is loading: rows × cols shimmering blocks. Purely visual;
 * the page around it says it is loading. Narrow screens show at most two columns. */
export function SkeletonGrid({
  rows = 1,
  cols = 1,
  variant = "tile",
  width,
  noShrink,
  paddedY,
}: SkeletonGridProps) {
  const view = skeletonGridView(rows, cols);
  return (
    <SkeletonGridBox columns={view.columns} width={width} noShrink={noShrink} paddedY={paddedY}>
      {view.cells.map((cell) => (
        <SkeletonCell key={cell} shape={variant} />
      ))}
    </SkeletonGridBox>
  );
}
