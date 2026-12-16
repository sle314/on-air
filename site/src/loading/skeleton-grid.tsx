import type { CSSProperties } from "react";
import { cn } from "@/shared/utils";

const SHAPES = {
  tile: "aspect-square rounded-xl",
  line: "h-5 rounded-md",
} as const;

export interface SkeletonGridProps {
  rows?: number;
  cols?: number;
  variant?: keyof typeof SHAPES;
  className?: string;
}

/** Stands in for a grid or list that is loading: rows × cols shimmering blocks. Purely visual;
 * the page around it says it is loading. Narrow screens show at most two columns. */
export function SkeletonGrid({
  rows = 1,
  cols = 1,
  variant = "tile",
  className,
}: SkeletonGridProps) {
  const columns = { "--cols": cols, "--cols-narrow": Math.min(cols, 2) } as CSSProperties;
  return (
    <div
      aria-hidden="true"
      style={columns}
      className={cn(
        "grid gap-4 grid-cols-[repeat(var(--cols-narrow),minmax(0,1fr))]",
        "sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))]",
        className,
      )}
    >
      {Array.from({ length: rows * cols }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: identical placeholders that never reorder
        <div key={index} data-slot="skeleton" className={cn("skeleton", SHAPES[variant])} />
      ))}
    </div>
  );
}
