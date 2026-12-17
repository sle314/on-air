import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/shared/utils";

const WIDTHS = {
  artwork: "w-40",
  title: "w-40",
  longTitle: "w-64",
  details: "w-72",
  tabs: "w-72",
  controls: "w-80",
} as const;

const SHAPES = {
  tile: "aspect-square rounded-xl",
  line: "h-5 rounded-md",
} as const;

export type SkeletonWidth = keyof typeof WIDTHS;
export type SkeletonShape = keyof typeof SHAPES;

export function SkeletonGridBox({
  columns,
  width,
  noShrink = false,
  paddedY = false,
  children,
}: {
  columns: CSSProperties;
  width?: SkeletonWidth;
  noShrink?: boolean;
  paddedY?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      style={columns}
      className={cn(
        "grid gap-4 grid-cols-[repeat(var(--cols-narrow),minmax(0,1fr))]",
        "sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))]",
        width && WIDTHS[width],
        noShrink && "shrink-0",
        paddedY && "py-2",
      )}
    >
      {children}
    </div>
  );
}

export function SkeletonCell({ shape }: { shape: SkeletonShape }) {
  return <div data-slot="skeleton" className={cn("skeleton", SHAPES[shape])} />;
}
