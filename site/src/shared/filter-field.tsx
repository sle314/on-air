import type { ReactNode } from "react";
import {
  ClearFilterLink,
  FilterFieldBox,
  FilterFieldHead,
  FilterFieldLabel,
  FilterFieldName,
} from "@/shared/filter-field.style";

/** A filter with its name above it, and beside the name a way to drop it once it is set;
 * without `id` the name is plain text, for a dropdown that names what it holds on its own
 * button. */
export function FilterField({
  id,
  label,
  clear,
  children,
}: {
  id?: string;
  label: string;
  /** The page without this filter, and what dropping it is called; left out while unset. */
  clear?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <FilterFieldBox>
      <FilterFieldHead>
        {id ? (
          <FilterFieldLabel htmlFor={id}>{label}</FilterFieldLabel>
        ) : (
          <FilterFieldName>{label}</FilterFieldName>
        )}
        {clear && <ClearFilterLink href={clear.href} label={clear.label} />}
      </FilterFieldHead>
      {children}
    </FilterFieldBox>
  );
}
