import { X } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";

export function RemoveFilterLink({
  href,
  label,
  onClick,
}: {
  href: string;
  label: string;
  onClick: (event: MouseEvent) => void;
}) {
  return (
    // The ::after box widens the 20px button to a 32px target without taking room.
    <Link
      href={href}
      scroll={false}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="relative grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground after:absolute after:-inset-1.5 hover:bg-muted hover:text-foreground"
    >
      <X aria-hidden className="size-3" />
    </Link>
  );
}

export function ClearAllLink({
  href,
  onClick,
  children,
}: {
  href: string;
  onClick: (event: MouseEvent) => void;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={onClick}
      className="text-muted-foreground text-sm underline hover:text-foreground"
    >
      {children}
    </Link>
  );
}
