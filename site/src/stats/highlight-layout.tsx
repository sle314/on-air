import type { ReactNode } from "react";
import type { Figure } from "@/stats/highlight-layout.helpers";
import {
  BoxTitle,
  CardBox,
  CardGridBox,
  CardNote,
  FigureLabel,
  FigureNote,
  FigureValue,
  GlanceAside,
  GlanceBox,
  GlanceCharts,
  GlanceFigure,
  GlanceFigures,
  GlanceStack,
} from "@/stats/highlight-layout.style";
import { useCard, useGlance } from "@/stats/use-highlight-layout";

export function Card({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const { heading } = useCard();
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
  const view = useGlance(beside);
  return (
    <GlanceStack>
      <CardGridBox>
        <GlanceBox labelledBy={view.heading} sharesRow={view.sharesRow}>
          <BoxTitle id={view.heading}>{title}</BoxTitle>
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
      </CardGridBox>
      {view.below && <GlanceCharts>{view.below}</GlanceCharts>}
    </GlanceStack>
  );
}

/** Cards side by side, one to three a row as the screen widens. */
export function CardGrid({ children }: { children: ReactNode }) {
  return <CardGridBox>{children}</CardGridBox>;
}
