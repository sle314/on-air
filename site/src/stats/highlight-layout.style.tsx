import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function CardBox({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <section aria-labelledby={labelledBy} className="space-y-2 rounded-lg border p-4 text-sm">
      {children}
    </section>
  );
}

export function BoxTitle({ id, children }: { id: string; children: string }) {
  return (
    <h3 id={id} className="font-heading font-semibold">
      {children}
    </h3>
  );
}

export function CardNote({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function GlanceStack({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function CardGridBox({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

export function GlanceBox({
  labelledBy,
  sharesRow,
  children,
}: {
  labelledBy: string;
  /** A chart sits beside it, so it leaves the wide screen's last column free. */
  sharesRow: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn(
        "space-y-3 rounded-lg border p-4 text-sm md:col-span-2",
        !sharesRow && "xl:col-span-3",
      )}
    >
      {children}
    </section>
  );
}

export function GlanceFigures({
  sharesRow,
  children,
}: {
  /** A chart sits beside them, so they keep to fewer columns. */
  sharesRow: boolean;
  children: ReactNode;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3",
        !sharesRow && "lg:grid-cols-5",
      )}
    >
      {children}
    </dl>
  );
}

export function GlanceFigure({ children }: { children: ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}

export function FigureLabel({ children }: { children: string }) {
  return <dt className="text-xs text-muted-foreground">{children}</dt>;
}

export function FigureValue({ children }: { children: string }) {
  return <dd className="font-heading text-xl font-semibold tabular-nums">{children}</dd>;
}

export function FigureNote({ children }: { children: string }) {
  return <dd className="text-xs text-muted-foreground">{children}</dd>;
}

export function GlanceAside({ children }: { children: ReactNode }) {
  return <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">{children}</div>;
}

export function GlanceCharts({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>;
}
