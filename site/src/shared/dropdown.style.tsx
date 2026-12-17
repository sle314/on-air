import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";
import { cn } from "@/shared/utils";

const PANEL_ALIGN = { start: "left-0", end: "right-0" };

export function DropdownRoot(props: Omit<ComponentProps<"details">, "className">) {
  return <details {...props} className="group relative" />;
}

export function DropdownButton({ children }: { children: ReactNode }) {
  return (
    <summary className="flex h-8 max-w-64 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm [&::-webkit-details-marker]:hidden">
      {children}
    </summary>
  );
}

export function DropdownSummary({ children }: { children: ReactNode }) {
  return <span className="truncate">{children}</span>;
}

export function DropdownArrow() {
  return (
    <ChevronDown
      aria-hidden
      className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
    />
  );
}

export function DropdownPanel({
  ref,
  shift,
  align,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  /** How far the panel is moved sideways to stay on screen, in pixels. */
  shift: number;
  align: keyof typeof PANEL_ALIGN;
  children: ReactNode;
}) {
  return (
    <div
      ref={ref}
      style={shift ? { transform: `translateX(${shift}px)` } : undefined}
      className={cn(
        "absolute z-30 mt-1 max-h-96 w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg",
        PANEL_ALIGN[align],
      )}
    >
      {children}
    </div>
  );
}
