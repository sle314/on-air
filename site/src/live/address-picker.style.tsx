import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ChangeEvent, MouseEvent, ReactNode } from "react";
import { cn } from "@/shared/utils";

export function PickerArea({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function PickerControls({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function PickerBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-x-6 gap-y-2">{children}</div>;
}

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

export function PickerToggleLink({
  href,
  onClick,
  children,
}: {
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: string;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
    >
      {children}
    </Link>
  );
}

export function PickerResults({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div aria-busy={busy} className={cn("space-y-4 transition-opacity", busy && "opacity-60")}>
      {children}
    </div>
  );
}
