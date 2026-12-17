"use client";

import { Popover } from "@base-ui/react/popover";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

/** A value that opens what it counts: on hover with a mouse, on tap with touch. */
export function Details({
  trigger,
  title,
  children,
  className,
  label,
  onOpenChange,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
  /** Names the trigger for screen readers when its own text doesn't, as a bar's doesn't. */
  label?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Popover.Root onOpenChange={onOpenChange}>
      <Popover.Trigger
        openOnHover
        delay={150}
        closeDelay={100}
        aria-label={label}
        className={cn(
          className ??
            "text-right underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:text-foreground data-popup-open:text-foreground",
        )}
      >
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="end" collisionPadding={8} className="z-50">
          <Popover.Popup className="max-h-80 w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-lg outline-none">
            <Popover.Title className="mb-2 text-xs font-medium text-muted-foreground">
              {title}
            </Popover.Title>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
