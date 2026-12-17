import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useTransition } from "react";
import { filterQuery, typed, whole } from "@/shared/filter-bar.helpers";
import { withQuery } from "@/shared/urls";

export function useFilterBar(action: string, clearsOnChange: Record<string, string[]>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const applied = useRef("");

  const queryOf = useCallback((drop: string[] = []) => {
    const element = form.current;
    if (!element) return "";
    return filterQuery(new FormData(element), drop, (name) => {
      const field = element.elements.namedItem(name);
      return field instanceof HTMLInputElement && !whole(field);
    });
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

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply();
  };

  return { formRef: form, pending, submit };
}
