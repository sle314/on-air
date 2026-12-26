import { type RefObject, useEffect, useRef, useState } from "react";
import { type JsonLoad, useJsonLoad } from "@/shared/use-json-load";
import { type Openable, panelUrl } from "@/stats/panel-request";
import type { PanelRow } from "@/stats/panel-row";
import { usePanelSource } from "@/stats/use-panel-scope";

export type Load = JsonLoad<PanelRow[]>;

const popupOf = (box: HTMLElement | null) => box?.closest<HTMLElement>('[role="dialog"]');

export function usePanelDetails(subject: Openable) {
  const { api, base } = usePanelSource();
  const url = panelUrl(api, base, subject);
  const boxRef = useRef<HTMLDivElement>(null);
  const { load, start, reset } = useJsonLoad<PanelRow[]>(() => popupOf(boxRef.current));
  const loadRows = () => start(url);

  return {
    load,
    boxRef,
    loadRows,
    openChange: (open: boolean) => {
      if (open && (load.state === "idle" || load.state === "failed")) loadRows();
      // A hover reopen briefly draws the old state, whose Try again would take focus.
      if (!open && load.state === "failed") reset();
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
    rows: load.state === "done" ? load.value : null,
    retry: () => {
      // The button goes away, and Firefox drops focus from a removed element without a trace.
      if (boxRef.current?.contains(document.activeElement)) popupOf(boxRef.current)?.focus();
      onRetry();
    },
  };
}
