import Link from "next/link";
import type { PanelRow } from "@/stats/panel-row";

/** A highlights popover's songs or episodes, each with its value. */
export function PanelList({ rows }: { rows: PanelRow[] }) {
  return (
    <ol className="space-y-1">
      {rows.map((row) => (
        <li key={row.key} className="flex items-baseline justify-between gap-3">
          {row.kind === "song" ? (
            <span className="min-w-0">
              <Link href={row.href} className="hover:underline">
                {row.text}
              </Link>
              {row.byline && (
                <span className="text-muted-foreground">
                  {" · "}
                  {row.byline}
                </span>
              )}
            </span>
          ) : (
            <Link href={row.href} title={row.hint} className="tabular-nums hover:underline">
              {row.text}
            </Link>
          )}
          {row.value && (
            <span className="shrink-0 text-muted-foreground tabular-nums">{row.value}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
