import { Popover } from "@base-ui/react/popover";
import type { ComponentProps } from "react";
import { cn } from "@/shared/utils";

export function DetailsTrigger({
  bar = false,
  ...props
}: Omit<ComponentProps<typeof Popover.Trigger>, "className"> & {
  /** One of a chart's bars: the whole bar opens it, with no underline. */
  bar?: boolean;
}) {
  return (
    <Popover.Trigger
      {...props}
      className={cn(
        bar
          ? "group flex h-full min-w-0 max-w-10 flex-1 flex-col"
          : "text-right underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:text-foreground data-popup-open:text-foreground",
      )}
    />
  );
}

export function DetailsPositioner(
  props: Omit<ComponentProps<typeof Popover.Positioner>, "className">,
) {
  return <Popover.Positioner {...props} className="z-50" />;
}

export function DetailsPopup(props: Omit<ComponentProps<typeof Popover.Popup>, "className">) {
  return (
    <Popover.Popup
      {...props}
      className="max-h-80 w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-lg outline-none"
    />
  );
}

export function DetailsTitle(props: Omit<ComponentProps<typeof Popover.Title>, "className">) {
  return <Popover.Title {...props} className="mb-2 text-xs font-medium text-muted-foreground" />;
}
