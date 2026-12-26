"use client";

import type { ReactNode } from "react";
import { FilterForm, FilterResults } from "@/shared/filter-bar.style";
import { useFilterBar } from "@/shared/use-filter-bar";

const CLEARS_NOTHING: Record<string, string[]> = {};

/** A GET form of filters that applies itself: a select as soon as it changes, a date once it
 * holds a whole date or loses focus, and fields in a dropdown when it closes. The results
 * below stay in view, dimmed, while the next ones load. */
export function FilterBar({
  action,
  filters,
  clearsOnChange = CLEARS_NOTHING,
  children,
  spacedRows,
  inline,
}: {
  action: string;
  filters: ReactNode;
  /** Fields a select's change leaves out, by the select's name. */
  clearsOnChange?: Record<string, string[]>;
  children?: ReactNode;
  spacedRows?: boolean;
  /** Its fields laid out among those of the panel around it, as if the form weren't there. */
  inline?: boolean;
}) {
  const { formRef, pending, submit } = useFilterBar(action, clearsOnChange);
  return (
    <>
      <FilterForm
        ref={formRef}
        action={action}
        spacedRows={spacedRows}
        inline={inline}
        onSubmit={submit}
      >
        {filters}
      </FilterForm>
      {children !== undefined && <FilterResults pending={pending}>{children}</FilterResults>}
    </>
  );
}
