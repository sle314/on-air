import { LoaderCircle } from "lucide-react";
import { getMessages } from "@/i18n";
import { cn } from "@/lib/utils";

/** Shows that an action is under way. Keep it mounted and toggle `active`: screen readers
 * announce a status region's changes, not one that appears with its text already in it. */
export function Spinner({
  active = true,
  label,
  className,
}: {
  active?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <output className="inline-flex items-center">
      {active && (
        <LoaderCircle
          aria-hidden="true"
          className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
        />
      )}
      <span className="sr-only">{active ? (label ?? getMessages().status.loading) : ""}</span>
    </output>
  );
}
