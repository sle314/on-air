import { type RefObject, useEffect, useRef, useState } from "react";
import { type PanelSubject, panelUrl } from "@/stats/panel-request";
import type { PanelRow } from "@/stats/panel-row";
import { usePanelBase } from "@/stats/use-panel-scope";

export type Load =
  | { state: "idle" | "loading" }
  /** `focus`: whether focus was in the popup, so Try again may take it. */
  | { state: "failed"; focus: boolean }
  | { state: "done"; rows: PanelRow[] };

const popupOf = (box: HTMLElement | null) => box?.closest<HTMLElement>('[role="dialog"]');

export function usePanelDetails(subject: PanelSubject) {
  const url = panelUrl(usePanelBase(), subject);
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const boxRef = useRef<HTMLDivElement>(null);
  // No abort on unmount: leaving a page keeps it, hidden, and rows that arrive serve its return.
  const loadRows = async () => {
    setLoad({ state: "loading" });
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`highlights panel ${response.status}`);
      const rows = (await response.json()) as PanelRow[];
      setLoad({ state: "done", rows });
    } catch {
      setLoad({
        state: "failed",
        focus: popupOf(boxRef.current)?.contains(document.activeElement) ?? false,
      });
    }
  };

  return {
    load,
    boxRef,
    loadRows,
    openChange: (open: boolean) => {
      if (open && (load.state === "idle" || load.state === "failed")) void loadRows();
      // A hover reopen briefly draws the old state, whose Try again would take focus.
      if (!open && load.state === "failed") setLoad({ state: "idle" });
    },
  };
}

export function usePanelContent(
  load: Load,
  boxRef: RefObject<HTMLDivElement | null>,
  onRetry: () => void,
) {
  const [afterMount, setAfterMount] = useState(false);
  // Screen readers announce the spinner's status only when it changes after mounting.
  useEffect(() => setAfterMount(true), []);
  const busy = load.state === "idle" || load.state === "loading";
  return {
    busy,
    announceBusy: afterMount && busy,
    failed: load.state === "failed",
    retryTakesFocus: load.state === "failed" && load.focus,
    rows: load.state === "done" ? load.rows : null,
    retry: () => {
      // The button goes away, and Firefox drops focus from a removed element without a trace.
      if (boxRef.current?.contains(document.activeElement)) popupOf(boxRef.current)?.focus();
      onRetry();
    },
  };
}
