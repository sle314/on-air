import { type ReactNode, useId } from "react";
import { type Figure, glanceView } from "@/stats/highlight-layout.helpers";
import {
  BoxTitle,
  CardBox,
  CardNote,
  FigureLabel,
  FigureNote,
  FigureValue,
  GlanceAside,
  GlanceBox,
  GlanceCharts,
  GlanceFigure,
  GlanceFigures,
  GlanceRow,
  GlanceStack,
} from "@/stats/highlight-layout.style";

export function Card({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const heading = useId();
  return (
    <CardBox labelledBy={heading}>
      <div>
        <BoxTitle id={heading}>{title}</BoxTitle>
        {note && <CardNote>{note}</CardNote>}
      </div>
      {children}
    </CardBox>
  );
}

/** A row of headline figures across the page, above the taller boxes. One chart `beside` it
 * shares the row on wide screens; two get a row of their own under it. */
export function Glance({
  title,
  figures,
  beside = [],
}: {
  title: string;
  figures: Figure[];
  beside?: ReactNode[] | ReactNode;
}) {
  const heading = useId();
  const view = glanceView(beside);
  return (
    <GlanceStack>
      <GlanceRow>
        <GlanceBox labelledBy={heading} sharesRow={view.sharesRow}>
          <BoxTitle id={heading}>{title}</BoxTitle>
          <GlanceFigures sharesRow={view.sharesRow}>
            {figures.map((figure) => (
              <GlanceFigure key={figure.label}>
                <FigureLabel>{figure.label}</FigureLabel>
                <FigureValue>{figure.value}</FigureValue>
                {figure.note && <FigureNote>{figure.note}</FigureNote>}
              </GlanceFigure>
            ))}
          </GlanceFigures>
        </GlanceBox>
        {view.aside && <GlanceAside>{view.aside}</GlanceAside>}
      </GlanceRow>
      {view.below && <GlanceCharts>{view.below}</GlanceCharts>}
    </GlanceStack>
  );
}
