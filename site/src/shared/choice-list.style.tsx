import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/shared/ui/input";

export function ChoiceListBox({ children }: { children: ReactNode }) {
  return <div className="space-y-3 text-sm">{children}</div>;
}

export function ChoiceSearch(props: Omit<ComponentProps<typeof Input>, "className">) {
  return <Input {...props} className="h-8" />;
}

export function ChoiceGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-1">
      {children}
    </ul>
  );
}

export function ChoiceLabel({ title, children }: { title: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: its checkbox comes in as children
    <label className="flex items-center gap-2 whitespace-nowrap" title={title}>
      {children}
    </label>
  );
}

export function ChoiceCheckbox(props: Omit<ComponentProps<"input">, "className" | "type">) {
  return <input type="checkbox" {...props} className="accent-primary" />;
}

export function ChoiceName({ children }: { children: ReactNode }) {
  return <span className="truncate">{children}</span>;
}
