import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function StarButton({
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
    <Button
      data-favorite-star=""
      variant={pressed ? "default" : "outline"}
      aria-pressed={pressed}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="min-h-11 min-w-11 sm:min-h-8"
    >
      {children}
    </Button>
  );
}

export function StarIcon({ filled }: { filled: boolean }) {
  return <Star aria-hidden="true" className={filled ? "fill-current" : undefined} />;
}

/** The button's word, from wider screens up; its name comes from its label everywhere. */
export function StarText({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="max-sm:hidden">
      {children}
    </span>
  );
}

export function StarError({ children }: { children: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}
