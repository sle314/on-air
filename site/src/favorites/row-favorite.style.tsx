import { Star } from "lucide-react";
import type { ReactNode } from "react";

const LOOK = {
  pressed: "text-primary",
  unpressed: "text-muted-foreground hover:text-foreground",
};

/** Icon only, 32px, with a 44px tap area. */
export function RowStarButton({
  pressed,
  label,
  disabled,
  onClick,
  children,
}: {
  pressed: boolean;
  label: string;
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

export function RowStarError({ children }: { children: string }) {
  return (
    <p role="alert" className="basis-full text-sm text-destructive">
      {children}
    </p>
  );
}
