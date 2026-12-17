import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/shared/utils";

export function TabRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {children}
    </nav>
  );
}

export function TabRowLink({
  current,
  ...props
}: Omit<ComponentProps<typeof Link>, "className"> & { current: boolean }) {
  return (
    <Link
      {...props}
      className={cn(
        "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
        current
          ? "border-foreground font-medium"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    />
  );
}
