import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/shared/utils";

export function TabRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex overflow-x-auto border-b sm:gap-1">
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
        "-mb-px shrink-0 border-b-2 px-2.5 py-2 text-sm sm:px-3",
        current
          ? "border-foreground font-medium"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    />
  );
}
