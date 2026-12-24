import { Check, Plus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function MarkBox({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2">{children}</div>;
}

export function MarkButton({
  pressed,
  ...props
}: Omit<ComponentProps<typeof Button>, "className" | "variant" | "aria-pressed"> & {
  pressed?: boolean;
}) {
  return (
    <Button
      {...props}
      variant={pressed ? "default" : "outline"}
      aria-pressed={pressed}
      className="min-h-11 sm:min-h-8"
    />
  );
}

export function MarkIcon({ marked }: { marked: boolean }) {
  return marked ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />;
}

export function MarkError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}
