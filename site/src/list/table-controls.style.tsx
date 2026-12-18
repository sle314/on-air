import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/shared/utils";

const PILL = "min-w-8 rounded-md px-2 py-1 text-center text-sm";
const CURRENT = "bg-secondary font-medium text-secondary-foreground";
const OTHER = "text-muted-foreground hover:bg-muted hover:text-foreground";
const STEP = "inline-flex items-center";

export function ChoiceNav({
  label,
  end = false,
  children,
}: {
  label: string;
  /** Pushed to the far end of the row it shares. */
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <nav aria-label={label} className={cn("flex flex-wrap items-center gap-1", end && "ml-auto")}>
      {children}
    </nav>
  );
}

export function LetterNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-0.5">
      {children}
    </nav>
  );
}

export function PageNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1">
      {children}
    </nav>
  );
}

export function ControlLabel({ children }: { children: ReactNode }) {
  return <span className="mr-1 text-sm text-muted-foreground">{children}</span>;
}

export function PillLink({
  current,
  ...props
}: Omit<ComponentProps<typeof Link>, "className"> & { current: boolean }) {
  return <Link {...props} className={cn(PILL, current ? CURRENT : OTHER)} />;
}

export function MissingLetter({ children }: { children: ReactNode }) {
  return (
    <span className={cn(PILL, "text-muted-foreground/40")} aria-hidden="true">
      {children}
    </span>
  );
}

export function PageGap() {
  return <span className={cn(PILL, "text-muted-foreground")}>…</span>;
}

export function StepLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return <Link {...props} className={cn(PILL, STEP, OTHER)} />;
}

export function StepUnavailable({ children }: { children: ReactNode }) {
  return <span className={cn(PILL, STEP, "text-muted-foreground/40")}>{children}</span>;
}

export function StepText({ children }: { children: ReactNode }) {
  return <span className="max-sm:sr-only">{children}</span>;
}

export function PreviousArrow() {
  return <ChevronLeft aria-hidden="true" className="size-4 sm:hidden" />;
}

export function NextArrow() {
  return <ChevronRight aria-hidden="true" className="size-4 sm:hidden" />;
}
