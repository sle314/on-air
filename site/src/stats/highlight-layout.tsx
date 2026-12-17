import { type ReactNode, useId } from "react";
import { cn } from "@/shared/utils";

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
    <section aria-labelledby={heading} className="space-y-2 rounded-lg border p-4 text-sm">
      <div>
        <h3 id={heading} className="font-heading font-semibold">
          {title}
        </h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export interface Figure {
  label: string;
  value: string;
  note?: string;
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
  const charts = (Array.isArray(beside) ? beside : [beside]).filter(Boolean);
  const alongside = charts.length === 1;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section
          aria-labelledby={heading}
          className={cn(
            "space-y-3 rounded-lg border p-4 text-sm md:col-span-2",
            !alongside && "xl:col-span-3",
          )}
        >
          <h3 id={heading} className="font-heading font-semibold">
            {title}
          </h3>
          <dl
            className={cn(
              "grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3",
              !alongside && "lg:grid-cols-5",
            )}
          >
            {figures.map((figure) => (
              <div key={figure.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{figure.label}</dt>
                <dd className="font-heading text-xl font-semibold tabular-nums">{figure.value}</dd>
                {figure.note && <dd className="text-xs text-muted-foreground">{figure.note}</dd>}
              </div>
            ))}
          </dl>
        </section>
        {alongside && <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">{charts[0]}</div>}
      </div>
      {charts.length > 1 && <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{charts}</div>}
    </div>
  );
}
