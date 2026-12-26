import type { ReactNode } from "react";

export function CountryFieldsBox({ children }: { children: ReactNode }) {
  return <div className="space-y-3 text-sm">{children}</div>;
}

export function PickLegend({ children }: { children: ReactNode }) {
  return <legend className="mb-2 text-muted-foreground">{children}</legend>;
}

export function ModeFieldset({ children }: { children: ReactNode }) {
  return <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">{children}</fieldset>;
}

export function ModeLegend({ children }: { children: ReactNode }) {
  return <legend className="sr-only">{children}</legend>;
}

export function ModeLabel({ children }: { children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: its radio comes in as children
    <label className="flex items-center gap-2">{children}</label>
  );
}

export function ModeRadio({
  name,
  value,
  defaultChecked,
}: {
  name: string;
  value: string;
  defaultChecked: boolean;
}) {
  return (
    <input
      type="radio"
      name={name}
      value={value}
      defaultChecked={defaultChecked}
      className="accent-primary"
    />
  );
}
