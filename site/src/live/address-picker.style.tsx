import { ChevronDown } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";

export function PickerLine({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 text-sm">{children}</div>;
}

export function PickerLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-muted-foreground">
      {children}
    </label>
  );
}

export function PickerSelectBox({ children }: { children: ReactNode }) {
  return <div className="relative w-fit max-w-full">{children}</div>;
}

export function PickerSelectField({
  id,
  value,
  onChange,
  children,
}: {
  id: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={onChange}
      className="h-8 max-w-80 appearance-none truncate rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-sm"
    >
      {children}
    </select>
  );
}

export function PickerSelectArrow() {
  return (
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
    />
  );
}
