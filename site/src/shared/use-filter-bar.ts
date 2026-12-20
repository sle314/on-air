import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useTransition } from "react";
import { filterQuery, SEARCH_PAUSE_MS, searching, typed, whole } from "@/shared/filter-bar.helpers";
import { withQuery } from "@/shared/urls";

export function useFilterBar(action: string, clearsOnChange: Record<string, string[]>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const applied = useRef("");
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const unapplied = useRef(false);

  const queryOf = useCallback((drop: string[] = []) => {
    const element = form.current;
    if (!element) return "";
    return filterQuery(new FormData(element), drop, (name) => {
      const field = element.elements.namedItem(name);
      return field instanceof HTMLInputElement && !whole(field);
    });
  }, []);

  const apply = useCallback(
    (drop: string[] = [], typing = false) => {
      clearTimeout(pause.current);
      unapplied.current = false;
      const query = queryOf(drop);
      if (query === applied.current) return;
      // Typing on in a search already applied replaces it, so Back skips each pause.
      const how = typing && searching(applied.current) ? "replace" : "push";
      applied.current = query;
      startTransition(() => router[how](withQuery(action, query), { scroll: false }));
    },
    [action, queryOf, router],
  );

  // Taken from the fields as rendered, not their live values: a box ticked while the last
  // change still loads isn't applied yet. While it loads, the page still renders the old
  // address, and what `apply` just sent stands.
  useEffect(() => {
    const element = form.current;
    if (element && !pending) {
      applied.current = filterQuery(renderedEntries(element), [], () => false);
      // Back or a removed filter changes what a search field holds. Its own results leave it
      // be, a space typed after the last word included, as do letters not yet applied.
      for (const field of element.querySelectorAll<HTMLInputElement>("input[type=search]")) {
        if (!unapplied.current && field.value.trim() !== field.defaultValue) {
          field.value = field.defaultValue;
        }
      }
    }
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
    const input = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLInputElement && field.type === "search") {
        clearTimeout(pause.current);
        unapplied.current = true;
        pause.current = setTimeout(() => apply([], true), SEARCH_PAUSE_MS);
      }
    };
    element.addEventListener("input", input);
    element.addEventListener("change", changed);
    element.addEventListener("focusout", left);
    // A details' toggle doesn't bubble, so it's caught on the way down.
    element.addEventListener("toggle", toggled, true);
    return () => {
      clearTimeout(pause.current);
      element.removeEventListener("input", input);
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

/** Each field's name and value as the page rendered it, in the order FormData gives them. */
function renderedEntries(form: HTMLFormElement): [string, string][] {
  const entries: [string, string][] = [];
  for (const field of form.elements) {
    if (field instanceof HTMLSelectElement && field.name && !field.disabled) {
      const options = [...field.options];
      const picked = options.filter((option) => option.defaultSelected);
      const shown =
        picked.length > 0 || field.multiple
          ? picked
          : options.filter((option) => !option.disabled).slice(0, 1);
      for (const option of shown) {
        if (!option.disabled) entries.push([field.name, option.value]);
      }
    } else if (field instanceof HTMLInputElement && field.name && !field.disabled) {
      const box = field.type === "checkbox" || field.type === "radio";
      if (!box) entries.push([field.name, field.defaultValue]);
      else if (field.defaultChecked) entries.push([field.name, field.value]);
    }
  }
  return entries;
}
