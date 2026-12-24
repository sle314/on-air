import { ChevronRight } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

export function DrillRows({
  numbered,
  start,
  children,
}: {
  numbered: boolean;
  start: number;
  children: ReactNode;
}) {
  const List = numbered ? "ol" : "ul";
  return (
    <List start={numbered ? start : undefined} className="divide-y">
      {children}
    </List>
  );
}

export function ShowAllButton({
  label,
  onClick,
  children,
}: {
  label?: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button size="sm" variant="ghost" className="mt-1" aria-label={label} onClick={onClick}>
      {children}
    </Button>
  );
}

export function DrillRowLine({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-1">{children}</div>;
}

export function DisclosureButton({
  ref,
  onClick,
  expanded,
  controls,
  label,
  children,
}: {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  expanded: boolean;
  controls?: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={label}
      className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}

export function DisclosureChevron({ open }: { open: boolean }) {
  return (
    <ChevronRight
      aria-hidden="true"
      className={cn("size-4 transition-transform motion-reduce:transition-none", {
        "rotate-90": open,
      })}
    />
  );
}

export function DisclosureGutter() {
  return <span className="size-8 shrink-0" />;
}

/** Takes the gap a row's spinner takes, so the ends of rows that open and rows that don't line
 * up, as a concert's mark does. */
export function SpinnerGutter() {
  return <span className="w-0 shrink-0" />;
}

export function DrillRowBody({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

export function DrillPanel({
  id,
  busy,
  nested,
  children,
}: {
  id: string;
  busy: boolean;
  nested: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      aria-busy={busy}
      className={cn(
        "ml-6 border-l pb-2 pl-8",
        // Only the outermost panel scrolls, so nested lists never trap the scroll in each other.
        !nested && "max-h-[min(32rem,70dvh)] overflow-y-auto",
      )}
    >
      {children}
    </div>
  );
}

export function OpenedNote({ children }: { children: string }) {
  return <p className="py-2 text-sm text-muted-foreground">{children}</p>;
}
