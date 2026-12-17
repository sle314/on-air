import Link from "next/link";
import type { ComponentProps } from "react";
import { buttonVariants } from "@/shared/ui/button";

export function ClearButtonLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link
      {...props}
      className={buttonVariants({ variant: "ghost", size: "sm", className: "mt-1 shrink-0" })}
    />
  );
}
