"use client";

import type { ReactNode, RefObject } from "react";
import { LoadFailed } from "@/loading/load-failed";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { Spinner } from "@/loading/spinner";
import { Details } from "@/shared/details";
import { PanelStatus } from "@/stats/panel-details.style";
import { PanelList } from "@/stats/panel-list";
import type { PanelSubject } from "@/stats/panel-request";
import { type Load, usePanelContent, usePanelDetails } from "@/stats/use-panel-details";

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
  const { load, boxRef, loadRows, openChange } = usePanelDetails(subject);
  return (
    <Details trigger={trigger} title={title} label={label} bar={bar} onOpenChange={openChange}>
      <PanelContent load={load} boxRef={boxRef} onRetry={loadRows} />
    </Details>
  );
}

/** Mounts with the popup, which unmounts its content on every close. */
function PanelContent({
  load,
  boxRef,
  onRetry,
}: {
  load: Load;
  boxRef: RefObject<HTMLDivElement | null>;
  onRetry: () => void;
}) {
  const { busy, announceBusy, failed, retryTakesFocus, rows, retry } = usePanelContent(
    load,
    boxRef,
    onRetry,
  );
  return (
    <>
      <PanelStatus>
        <Spinner active={announceBusy} />
      </PanelStatus>
      <div ref={boxRef} aria-busy={busy}>
        {busy && <SkeletonGrid rows={3} variant="line" />}
        {failed && <LoadFailed onRetry={retry} takeFocus={retryTakesFocus} />}
        {rows && <PanelList rows={rows} />}
      </div>
    </>
  );
}
