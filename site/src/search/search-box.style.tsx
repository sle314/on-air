import { Search } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/shared/ui/input";

const REGION = {
  corner: "order-last w-full sm:order-none sm:w-auto sm:min-w-64",
  wide: "w-full",
};

export function SearchRegion({
  label,
  wide,
  children,
}: {
  label: string;
  wide: boolean;
  children: ReactNode;
}) {
  return (
    <search aria-label={label} className={wide ? REGION.wide : REGION.corner}>
      {children}
    </search>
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
