import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/shared/ui/button";

/** A quiet button-styled link that drops a filter. */
export function ClearLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm", className })}>
      {children}
    </Link>
  );
}
