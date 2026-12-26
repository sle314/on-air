import type { ComponentProps } from "react";
import { cn } from "@/shared/utils";

export function FilterForm({
  spacedRows = false,
  inline = false,
  ...props
}: Omit<ComponentProps<"form">, "className"> & {
  spacedRows?: boolean;
  inline?: boolean;
}) {
  return (
    <form {...props} className={cn("peer", spacedRows && "space-y-3", inline && "contents")} />
  );
}

export function FilterResults({
  pending,
  ...props
}: Omit<ComponentProps<"div">, "className" | "aria-busy"> & { pending: boolean }) {
  return (
    <div
      {...props}
      aria-busy={pending}
      // A field in the form that navigates on its own marks itself pending; the results dim for it too.
      className={cn(
        "transition-opacity peer-has-[[data-pending]]:opacity-60",
        pending && "opacity-60",
      )}
    />
  );
}
