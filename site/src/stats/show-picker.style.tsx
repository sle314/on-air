import { ChevronDown } from "lucide-react";
import type { ChangeEventHandler, ReactNode } from "react";

export function ShowPickerBox({ children }: { children: ReactNode }) {
  return <div className="relative w-fit max-w-full">{children}</div>;
}

export function ShowPickerField({
  id,
  busy,
  onChange,
  children,
}: {
  id: string;
  busy: boolean;
  onChange: ChangeEventHandler<HTMLSelectElement>;
  children: ReactNode;
}) {
  return (
    <select
      id={id}
      defaultValue=""
      aria-busy={busy}
      onChange={onChange}
      className="h-8 max-w-72 appearance-none truncate rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-sm aria-busy:opacity-60"
    >
      {children}
    </select>
  );
}

export function ShowPickerArrow() {
  return (
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
    />
  );
}
