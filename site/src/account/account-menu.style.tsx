import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function AccountLinks({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-1">{children}</div>;
}

export function AccountLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center rounded-md px-2.5 text-sm font-medium hover:bg-muted sm:min-h-8"
    >
      {children}
    </Link>
  );
}

export function AccountButton(props: Omit<ComponentProps<typeof Button>, "className">) {
  return <Button variant="ghost" {...props} />;
}
