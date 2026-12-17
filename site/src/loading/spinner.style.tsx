import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function SpinnerStatus({ children }: { children: ReactNode }) {
  return <output className="inline-flex items-center">{children}</output>;
}

export function SpinnerIcon({
  gapAfter = false,
  muted = false,
}: {
  gapAfter?: boolean;
  muted?: boolean;
}) {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn(
        "size-4 animate-spin motion-reduce:animate-none",
        gapAfter && "mr-1",
        muted && "text-muted-foreground",
      )}
    />
  );
}

export function SpinnerLabel({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
