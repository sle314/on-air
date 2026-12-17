"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

/** Room kept between an open panel and the window's edge. */
const EDGE = 8;

import { cn } from "@/shared/utils";

/** A button that opens a panel below it, closing on a click outside or Escape. Built on
 * <details>, so fields inside it stay in their form and submit while it is closed. */
export function Dropdown({
  summary,
  children,
  align = "start",
}: {
  summary: ReactNode;
  children: ReactNode;
  /** Which edge of the button the panel lines up with; "end" for buttons near the right. */
  align?: "start" | "end";
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  // Where the filters wrap decides where a button lands, so the panel moves back on screen
  // once it opens instead of trusting its side.
  const placePanel = () => {
    const box = panel.current?.getBoundingClientRect();
    if (!details.current?.open || !box) return setShift(0);
    const unshifted = box.left - shift;
    const width = document.documentElement.clientWidth;
    const over = unshifted + box.width - (width - EDGE);
    setShift(
      over > 0 ? -Math.min(over, unshifted - EDGE) : unshifted < EDGE ? EDGE - unshifted : 0,
    );
  };
  useEffect(() => {
    const close = (event: Event) => {
      const element = details.current;
      if (!element?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        element.open = false;
        element.querySelector("summary")?.focus();
      } else if (event.target instanceof Node && !element.contains(event.target)) {
        element.open = false;
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={details} className="group relative" onToggle={placePanel}>
      <summary className="flex h-8 max-w-64 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm [&::-webkit-details-marker]:hidden">
        <span className="truncate">{summary}</span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div
        ref={panel}
        style={shift ? { transform: `translateX(${shift}px)` } : undefined}
        className={cn(
          "absolute z-30 mt-1 max-h-96 w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg",
          align === "end" ? "right-0" : "left-0",
        )}
      >
        {children}
      </div>
    </details>
  );
}
