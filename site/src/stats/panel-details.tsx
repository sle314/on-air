"use client";

import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { LoadFailed } from "@/loading/load-failed";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { Spinner } from "@/loading/spinner";
import { Details } from "@/shared/details";
import { PanelList } from "@/stats/panel-list";
import { type PanelSubject, panelUrl } from "@/stats/panel-request";
import type { PanelRow } from "@/stats/panel-row";
import { usePanelBase } from "@/stats/panel-scope";

type Load =
  | { state: "idle" | "loading" }
  /** `focus`: whether focus was in the popup, so Try again may take it. */
  | { state: "failed"; focus: boolean }
  | { state: "done"; rows: PanelRow[] };

const popupOf = (box: HTMLElement | null) => box?.closest<HTMLElement>('[role="dialog"]');

/** A highlights value that opens what it counts, loaded the first time it opens. */
export function PanelDetails({
  trigger,
  title,
  subject,
  label,
  bar,
}: {
  trigger: ReactNode;
  title: string;
  subject: PanelSubject;
  label?: string;
  /** The trigger is one of a chart's bars. */
  bar?: boolean;
}) {
  const url = panelUrl(usePanelBase(), subject);
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const box = useRef<HTMLDivElement>(null);
  // No abort on unmount: leaving a page keeps it, hidden, and rows that arrive serve its return.
  const fetchRows = async () => {
    setLoad({ state: "loading" });
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`highlights panel ${response.status}`);
      const rows = (await response.json()) as PanelRow[];
      setLoad({ state: "done", rows });
    } catch {
      setLoad({
        state: "failed",
        focus: popupOf(box.current)?.contains(document.activeElement) ?? false,
      });
    }
  };

  return (
    <Details
      trigger={trigger}
      title={title}
      label={label}
      bar={bar}
      onOpenChange={(open) => {
        if (open && (load.state === "idle" || load.state === "failed")) void fetchRows();
        // A hover reopen briefly draws the old state, whose Try again would take focus.
        if (!open && load.state === "failed") setLoad({ state: "idle" });
      }}
    >
      <PanelContent load={load} box={box} onRetry={fetchRows} />
    </Details>
  );
}

/** Mounts with the popup, which unmounts its content on every close. */
function PanelContent({
  load,
  box,
  onRetry,
}: {
  load: Load;
  box: RefObject<HTMLDivElement | null>;
  onRetry: () => void;
}) {
  const [afterMount, setAfterMount] = useState(false);
  // Screen readers announce the spinner's status only when it changes after mounting.
  useEffect(() => setAfterMount(true), []);
  const busy = load.state === "idle" || load.state === "loading";
  const retry = () => {
    // The button goes away, and Firefox drops focus from a removed element without a trace.
    if (box.current?.contains(document.activeElement)) popupOf(box.current)?.focus();
    onRetry();
  };
  return (
    <>
      <div className="sr-only">
        <Spinner active={afterMount && busy} />
      </div>
      <div ref={box} aria-busy={busy}>
        {busy && <SkeletonGrid rows={3} variant="line" />}
        {load.state === "failed" && <LoadFailed onRetry={retry} takeFocus={load.focus} />}
        {load.state === "done" && <PanelList rows={load.rows} />}
      </div>
    </>
  );
}
