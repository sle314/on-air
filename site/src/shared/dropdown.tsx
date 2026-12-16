"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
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
    <details ref={details} className="group relative">
      <summary className="flex h-8 max-w-64 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm [&::-webkit-details-marker]:hidden">
        <span className="truncate">{summary}</span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div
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
