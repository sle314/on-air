import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Input } from "@/shared/ui/input";

export function FilterFieldBox({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-0.5 text-sm">{children}</div>;
}

export function FilterFieldHead({ children }: { children: ReactNode }) {
  return <span className="flex items-center justify-between gap-2">{children}</span>;
}

export function FilterFieldLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-muted-foreground text-xs">
      {children}
    </label>
  );
}

export function FilterFieldName({ children }: { children: string }) {
  return <span className="text-muted-foreground text-xs">{children}</span>;
}

export function ClearFilterLink({ href, label }: { href: string; label: string }) {
  return (
    // The ::after box widens the 18px button to a 24px target without taking room.
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      title={label}
      className="relative -my-1 rounded-sm p-0.5 text-muted-foreground after:absolute after:-inset-[3px] hover:bg-muted hover:text-foreground"
    >
      <X aria-hidden className="size-3.5" />
    </Link>
  );
}

export function FilterSelectBox({ children }: { children: ReactNode }) {
  return <div className="relative w-fit max-w-full">{children}</div>;
}

export function FilterSelectField({
  id,
  name,
  defaultValue,
  required,
  children,
}: {
  id: string;
  name: string;
  defaultValue: string;
  required: boolean;
  children: ReactNode;
}) {
  return (
    <select
      id={id}
      name={name}
      required={required}
      defaultValue={defaultValue}
      className="h-8 max-w-72 appearance-none truncate rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-sm"
    >
      {children}
    </select>
  );
}

export function FilterSelectArrow() {
  return (
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
    />
  );
}

export function SearchFilterField({
  id,
  defaultValue,
  placeholder,
}: {
  id: string;
  defaultValue: string;
  placeholder: string;
}) {
  return (
    <Input
      type="search"
      id={id}
      name="q"
      enterKeyHint="search"
      autoComplete="off"
      defaultValue={defaultValue}
      placeholder={placeholder}
      // The filter's own clear link above it is the one way to empty it, as on every filter.
      className="w-64 max-w-full [&::-webkit-search-cancel-button]:appearance-none"
    />
  );
}

export function YearField({
  name,
  defaultValue,
  placeholder,
  label,
}: {
  name: string;
  defaultValue: number | string;
  placeholder: string;
  label: string;
}) {
  return (
    <Input
      type="number"
      name={name}
      inputMode="numeric"
      min={1000}
      max={9999}
      defaultValue={defaultValue}
      placeholder={placeholder}
      aria-label={label}
      className="w-20"
    />
  );
}

export function EpisodeList({ children }: { children: ReactNode }) {
  return <ul className="space-y-1">{children}</ul>;
}

export function EpisodeLabel({ children }: { children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: its checkbox comes in as children
    <label className="flex items-baseline gap-2 text-sm">{children}</label>
  );
}

export function EpisodeCheckbox({
  name,
  value,
  defaultChecked,
}: {
  name: string;
  value: number;
  defaultChecked: boolean;
}) {
  return (
    <input
      type="checkbox"
      name={name}
      value={value}
      defaultChecked={defaultChecked}
      className="accent-primary"
    />
  );
}

export function EpisodeDay({ children }: { children: string }) {
  return <span className="shrink-0 tabular-nums">{children}</span>;
}

export function EpisodeTitle({ children }: { children: string }) {
  return <span className="truncate text-muted-foreground">{children}</span>;
}

export function DateFieldInput({
  id,
  name,
  defaultValue,
}: {
  id: string;
  name: string;
  defaultValue: string;
}) {
  return <Input id={id} type="date" name={name} defaultValue={defaultValue} className="w-36" />;
}
