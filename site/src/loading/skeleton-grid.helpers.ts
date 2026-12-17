import type { CSSProperties } from "react";

export function skeletonGridView(
  rows: number,
  cols: number,
): { columns: CSSProperties; cells: number[] } {
  return {
    columns: { "--cols": cols, "--cols-narrow": Math.min(cols, 2) } as CSSProperties,
    cells: Array.from({ length: rows * cols }, (_, index) => index),
  };
}
