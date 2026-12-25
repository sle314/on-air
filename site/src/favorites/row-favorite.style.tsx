import { Star, X } from "lucide-react";
import type { ReactNode } from "react";

const LOOK = {
  pressed: "text-primary",
  unpressed: "text-muted-foreground hover:text-foreground",
};

/** Icon only, 32px, with a 44px tap area. */
export function RowStarButton({
  pressed,
  label,
  title,
  disabled,
  onClick,
  children,
}: {
  pressed: boolean;
  label: string;
  title: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-row-favorite-star=""
      aria-pressed={pressed}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex size-8 shrink-0 items-center justify-center rounded-md transition-colors after:absolute after:-inset-1.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 ${LOOK[pressed ? "pressed" : "unpressed"]}`}
    >
      {children}
    </button>
  );
}

export function RowStarIcon({ filled }: { filled: boolean }) {
  return <Star aria-hidden="true" className={filled ? "size-4 fill-current" : "size-4"} />;
}

export function RowFavoriteError({ children }: { children: string }) {
  return (
    <p role="alert" className="basis-full text-sm text-destructive">
      {children}
    </p>
  );
}

export function RowRemoveButton({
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

export function RowRemoveIcon() {
  return <X aria-hidden="true" className="size-4" />;
}

/** The button's words, from wider screens up; its name comes from its label everywhere. */
export function RowRemoveText({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="max-sm:hidden">
      {children}
    </span>
  );
}
