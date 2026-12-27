import { Disc3, UserRound } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { ArtworkPlacement } from "@/artwork/artwork.helpers";
import { FallibleImage } from "@/artwork/fallible-image";
import { cn } from "@/shared/utils";

const PLACEMENTS = {
  pageHeader: "w-40 shrink-0",
  pageHeaderFigure: "",
  gridTile: "transition-opacity group-hover:opacity-90",
  rowThumbnail: "size-10 shrink-0",
} satisfies Record<ArtworkPlacement, string>;

export function ArtworkFrame({
  placement,
  portrait,
  logo,
  children,
}: {
  placement: ArtworkPlacement;
  portrait: boolean;
  logo: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative aspect-square overflow-hidden rounded-xl bg-muted",
        logo && "ring-1 ring-border",
        PLACEMENTS[placement],
        placement === "rowThumbnail" && (portrait ? "rounded-full" : "rounded-md"),
      )}
    >
      {children}
    </div>
  );
}

export function ArtworkPlaceholder({ portrait }: { portrait: boolean }) {
  const Placeholder = portrait ? UserRound : Disc3;
  return (
    <Placeholder
      aria-hidden="true"
      className="absolute inset-0 m-auto size-1/3 text-muted-foreground/50"
    />
  );
}

export function ArtworkImage({
  logo,
  ...props
}: Omit<ComponentProps<typeof FallibleImage>, "className"> & { logo: boolean }) {
  // A logo is often lines on nothing: on white it reads in every theme, and hides the placeholder.
  return (
    <FallibleImage
      {...props}
      className={logo ? "bg-white object-contain p-[10%]" : "object-cover"}
    />
  );
}
