import { useRef, useState } from "react";

export type JsonLoad<T> =
  | { state: "idle" | "loading" }
  /** `focus`: whether focus was in the part that shows it, so a retry button may take it. */
  | { state: "failed"; focus: boolean }
  | { state: "done"; value: T };

/** Loads JSON on demand, keeping the newest request's answer and whether focus was in
 * `focusArea` when it failed. */
export function useJsonLoad<T>(focusArea: () => HTMLElement | null | undefined) {
  const [load, setLoad] = useState<JsonLoad<T>>({ state: "idle" });
  // No abort on unmount: leaving a page keeps it, hidden, and what arrives shows on return.
  const request = useRef<AbortController | null>(null);

  const fetchJson = async (url: string) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoad({ state: "loading" });
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      const value = (await response.json()) as T;
      if (!controller.signal.aborted) setLoad({ state: "done", value });
    } catch {
      if (controller.signal.aborted) return;
      setLoad({ state: "failed", focus: focusArea()?.contains(document.activeElement) ?? false });
    }
  };

  const reset = () => {
    request.current?.abort();
    setLoad({ state: "idle" });
  };

  return { load, start: (url: string) => void fetchJson(url), reset };
}
