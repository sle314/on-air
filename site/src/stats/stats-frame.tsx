import type { ReactNode } from "react";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import {
  CountedLine,
  ResultsHead,
  StatsBodyBox,
  StatsPageStack,
  StatsResultsBox,
} from "@/stats/stats-frame.style";

/** A stats page: its heading, switch and body, one under the other. */
export function StatsPage({ children }: { children: ReactNode }) {
  return <StatsPageStack>{children}</StatsPageStack>;
}

/** The filters above the results. */
export function StatsBody({ children }: { children: ReactNode }) {
  return <StatsBodyBox>{children}</StatsBodyBox>;
}

/** What is counted, as chips and a line saying how much, then the tabs and the tab shown. */
export function StatsResults({
  applied,
  counted,
  tabs,
  children,
}: {
  applied: ReactNode;
  counted: string | null;
  tabs?: ReactNode;
  children: ReactNode;
}) {
  return (
    <StatsResultsBox>
      <ResultsHead>
        {applied}
        {counted && <CountedLine>{counted}</CountedLine>}
      </ResultsHead>
      {tabs}
      {children}
    </StatsResultsBox>
  );
}

/** Stands in for the filters and the first cards while a stats page loads. */
export function StatsLoading() {
  return (
    <LoadingPage>
      <SkeletonGrid rows={1} cols={4} variant="line" width="controls" />
      <SkeletonGrid rows={2} cols={3} />
    </LoadingPage>
  );
}
