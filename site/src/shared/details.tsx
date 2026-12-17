"use client";

import { Popover } from "@base-ui/react/popover";
import type { ReactNode } from "react";
import {
  DetailsPopup,
  DetailsPositioner,
  DetailsTitle,
  DetailsTrigger,
} from "@/shared/details.style";

/** A value that opens what it counts: on hover with a mouse, on tap with touch. */
export function Details({
  trigger,
  title,
  children,
  bar,
  label,
  onOpenChange,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode;
  /** The trigger is one of a chart's bars. */
  bar?: boolean;
  /** Names the trigger for screen readers when its own text doesn't, as a bar's doesn't. */
  label?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Popover.Root onOpenChange={onOpenChange}>
      <DetailsTrigger openOnHover delay={150} closeDelay={100} aria-label={label} bar={bar}>
        {trigger}
      </DetailsTrigger>
      <Popover.Portal>
        <DetailsPositioner sideOffset={6} align="end" collisionPadding={8}>
          <DetailsPopup>
            <DetailsTitle>{title}</DetailsTitle>
            {children}
          </DetailsPopup>
        </DetailsPositioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
