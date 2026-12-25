import { X } from "lucide-react";
import type { ReactNode } from "react";

export function RowRemovalButton({
  label,
  busy,
  onClick,
  children,
}: {
  label: string;
  /** Saving, but still focusable. */
  busy: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-busy={busy}
      onClick={onClick}
      className="relative inline-flex size-8 shrink-0 items-center justify-center gap-1 rounded-md border border-border text-sm transition-colors after:absolute after:-inset-1.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-busy:opacity-50 sm:w-auto sm:px-2"
    >
      {children}
    </button>
  );
}

export function RowRemovalIcon() {
  return <X aria-hidden="true" className="size-4" />;
}

/** The button's words, from wider screens up; its name comes from its label everywhere. */
export function RowRemovalText({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="max-sm:hidden">
      {children}
    </span>
  );
}

export function RowRemovalError({ children }: { children: string }) {
  return (
    <p role="alert" className="basis-full text-sm text-destructive">
      {children}
    </p>
  );
}
