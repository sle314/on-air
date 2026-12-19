import Form from "next/form";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/shared/ui/input";

export function RangeRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-x-3 gap-y-2">{children}</div>;
}

export function RangeForm(props: Omit<ComponentProps<typeof Form>, "className">) {
  return <Form {...props} className="flex flex-wrap items-end gap-x-3 gap-y-2" />;
}

export function RangeLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="grid gap-1 text-sm text-muted-foreground">
      {children}
    </label>
  );
}

export function RangeInput({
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
