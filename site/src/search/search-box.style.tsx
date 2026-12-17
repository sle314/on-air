import { Search } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/shared/ui/input";

export function SearchRegion({ children }: { children: ReactNode }) {
  return (
    <search className="order-last w-full sm:order-none sm:w-auto sm:min-w-64">{children}</search>
  );
}

export function SearchForm(props: Omit<ComponentProps<"form">, "className">) {
  return <form {...props} className="relative flex items-center" />;
}

export function SearchIcon() {
  return (
    <Search
      aria-hidden="true"
      className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground"
    />
  );
}

export function SearchInput(props: Omit<ComponentProps<typeof Input>, "className">) {
  return <Input {...props} className="pr-8 pl-8" />;
}

export function SearchSpinnerSlot({ children }: { children: ReactNode }) {
  return <span className="absolute right-2.5">{children}</span>;
}
