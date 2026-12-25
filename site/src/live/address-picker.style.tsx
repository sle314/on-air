import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ChangeEvent, MouseEvent, ReactNode } from "react";
import { cn } from "@/shared/utils";

export function PickerArea({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function PickerField({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-0.5 text-sm">{children}</div>;
}

export function PickerLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-muted-foreground text-xs">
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

export function PickerToggleLabel({ children }: { children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: its tick box comes in as children
    <label className="flex h-8 cursor-pointer items-center gap-2 text-sm">{children}</label>
  );
}

export function PickerToggleBox({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <input
      id={id}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      className="size-4 accent-primary"
    />
  );
}

export function PickerResults({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div aria-busy={busy} className={cn("space-y-4 transition-opacity", busy && "opacity-60")}>
      {children}
    </div>
  );
}
