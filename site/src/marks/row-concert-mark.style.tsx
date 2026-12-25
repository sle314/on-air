import { Check, Plus, X } from "lucide-react";
import type { ReactNode } from "react";

const LOOK = {
  pressed: "border-primary bg-primary text-primary-foreground",
  unpressed: "border-border hover:bg-muted",
};

export function RowMarkButton({
  pressed,
  label,
  title,
  disabled,
  busy,
  onClick,
  children,
}: {
  /** Left out for a button that does one thing, as Unmark. */
  pressed?: boolean;
  label: string;
  /** Left out where the words say it. */
  title?: string;
  disabled?: boolean;
  /** Saving, but still focusable. */
  busy?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-concert-mark=""
      aria-pressed={pressed}
      aria-label={label}
      title={title}
      disabled={disabled}
      aria-busy={busy}
      onClick={onClick}
      className={`relative inline-flex size-8 shrink-0 items-center justify-center gap-1 rounded-md border text-sm transition-colors after:absolute after:-inset-1.5 disabled:opacity-50 aria-busy:opacity-50 sm:w-auto sm:px-2 ${LOOK[pressed ? "pressed" : "unpressed"]}`}
    >
      {children}
    </button>
  );
}

export function RowMarkIcon({ marked }: { marked: boolean }) {
  return marked ? (
    <Check aria-hidden="true" className="size-4" />
  ) : (
    <Plus aria-hidden="true" className="size-4" />
  );
}

export function RowUnmarkIcon() {
  return <X aria-hidden="true" className="size-4" />;
}

/** The button's words, from wider screens up; its name comes from its label everywhere. */
export function RowMarkText({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="max-sm:hidden">
      {children}
    </span>
  );
}

export function RowMarkError({ children }: { children: string }) {
  return (
    <p role="alert" className="basis-full text-sm text-destructive">
      {children}
    </p>
  );
}
