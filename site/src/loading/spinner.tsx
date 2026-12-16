import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/utils";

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
  const t = useTranslations("status");
  return (
    <output className="inline-flex items-center">
      {active && (
        <LoaderCircle
          aria-hidden="true"
          className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
        />
      )}
      <span className="sr-only">{active ? (label ?? t("loading")) : ""}</span>
    </output>
  );
}
