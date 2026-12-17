"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useTransition } from "react";
import { withQuery } from "@/shared/urls";
import { cn } from "@/shared/utils";

/** A date field passes through years such as 0002 while one is typed; earlier than this is
 * taken as still being typed. */
const FIRST_YEAR = 1900;

const CLEARS_NOTHING: Record<string, string[]> = {};

/** A GET form of filters that applies itself: a select as soon as it changes, a date once it
 * holds a whole date or loses focus, and fields in a dropdown when it closes. The results
 * below stay in view, dimmed, while the next ones load. */
export function FilterBar({
  action,
  filters,
  clearsOnChange = CLEARS_NOTHING,
  children,
  className,
}: {
  action: string;
  filters: ReactNode;
  /** Fields a select's change leaves out, by the select's name. */
  clearsOnChange?: Record<string, string[]>;
  children?: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const applied = useRef("");

  const queryOf = useCallback((drop: string[] = []) => {
    const search = new URLSearchParams();
    if (!form.current) return "";
    for (const [name, value] of new FormData(form.current)) {
      const field = form.current.elements.namedItem(name);
      const half = field instanceof HTMLInputElement && !whole(field);
      if (typeof value === "string" && value !== "" && !drop.includes(name) && !half) {
        search.append(name, value);
      }
    }
    return search.toString();
  }, []);

  const apply = useCallback(
    (drop: string[] = []) => {
      const query = queryOf(drop);
      if (query === applied.current) return;
      applied.current = query;
      startTransition(() => router.push(withQuery(action, query), { scroll: false }));
    },
    [action, queryOf, router],
  );

  useEffect(() => {
    applied.current = queryOf();
  });

  useEffect(() => {
    const element = form.current;
    if (!element) return;
    const changed = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLSelectElement) {
        apply(clearsOnChange[field.name] ?? []);
      } else if (field instanceof HTMLInputElement && typed(field) && whole(field)) {
        apply();
      }
    };
    const left = (event: FocusEvent) => {
      const field = event.target;
      if (field instanceof HTMLInputElement && typed(field) && whole(field)) apply();
    };
    const toggled = (event: Event) => {
      if (event.target instanceof HTMLDetailsElement && !event.target.open) apply();
    };
    element.addEventListener("change", changed);
    element.addEventListener("focusout", left);
    // A details' toggle doesn't bubble, so it's caught on the way down.
    element.addEventListener("toggle", toggled, true);
    return () => {
      element.removeEventListener("change", changed);
      element.removeEventListener("focusout", left);
      element.removeEventListener("toggle", toggled, true);
    };
  }, [apply, clearsOnChange]);

  return (
    <>
      <form
        ref={form}
        action={action}
        className={className}
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        {filters}
      </form>
      {children !== undefined && (
        <div aria-busy={pending} className={cn("transition-opacity", pending && "opacity-60")}>
          {children}
        </div>
      )}
    </>
  );
}

const typed = (field: HTMLInputElement) => field.type === "date" || field.type === "number";

/** Whether a typed field holds a value worth applying: empty, or a date or year typed out to
 * its full year, not one still being typed. */
function whole(field: HTMLInputElement): boolean {
  if (field.value === "") return true;
  if (field.type === "date") return Number.parseInt(field.value.slice(0, 4), 10) >= FIRST_YEAR;
  if (field.type === "number") return field.value.length === 4;
  return true;
}
