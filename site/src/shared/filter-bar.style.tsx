import type { ComponentProps } from "react";
import { cn } from "@/shared/utils";

export function FilterForm({
  spacedRows = false,
  ...props
}: Omit<ComponentProps<"form">, "className"> & {
  spacedRows?: boolean;
}) {
  return <form {...props} className={spacedRows ? "space-y-3" : undefined} />;
}

export function FilterResults({
  pending,
  ...props
}: Omit<ComponentProps<"div">, "className" | "aria-busy"> & { pending: boolean }) {
  return (
    <div
      {...props}
      aria-busy={pending}
      className={cn("transition-opacity", pending && "opacity-60")}
    />
  );
}
