"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { childrenUrl } from "@/drill/child-request";
import type { Children } from "@/drill/children";
import { RowView } from "@/list/row-view";
import { type ListRow, type NodeKind, opensUnder } from "@/list/rows";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { Spinner } from "@/loading/spinner";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

/** How many rows an opened row shows before offering the rest. */
const FIRST_CHILDREN = 20;

/** A list whose rows open in place to show what is under them, e.g. an artist's songs. */
export function DrillList({
  rows,
  start = 1,
  numbered = true,
  above = [],
  nested = false,
  limit,
  under,
}: {
  rows: ListRow[];
  start?: number;
  numbered?: boolean;
  /** The kinds already shown above this list, by its page or by open rows, outermost first. */
  above?: readonly NodeKind[];
  /** Whether this list is inside an opened row. */
  nested?: boolean;
  /** Rows shown until the rest are asked for. */
  limit?: number;
  /** The title of the row these rows are under, to name the button that shows the rest. */
  under?: string;
}) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const t = useTranslations("drill");
  const shown = all || limit === undefined ? rows : rows.slice(0, limit);
  const List = numbered ? "ol" : "ul";
  const rankDigits = String(start + shown.length - 1).length;
  // A row keeps a chevron's width free only to line up with a row beside it that has one.
  const gutter = rows.some((row) => row.node && opensUnder(row.node.kind, above));

  // The button goes away once pressed, so focus moves on to the first row it revealed.
  useEffect(() => {
    if (all && limit !== undefined) {
      list.current
        ?.querySelector<HTMLElement>(`:scope > * > li:nth-child(${limit + 1}) :is(a, button)`)
        ?.focus();
    }
  }, [all, limit]);

  return (
    <div ref={list}>
      <List start={numbered ? start : undefined} className="divide-y">
        {shown.map((row, index) => (
          <DrillRow
            key={row.key}
            row={row}
            rank={numbered ? start + index : undefined}
            rankDigits={rankDigits}
            above={above}
            nested={nested}
            gutter={gutter}
          />
        ))}
      </List>
      {shown.length < rows.length && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-1"
          aria-label={under && t("showAllUnder", { count: rows.length, title: under })}
          onClick={() => setAll(true)}
        >
          {t("showAll", { count: rows.length })}
        </Button>
      )}
    </div>
  );
}

type Load =
  | { state: "idle" | "loading" }
  /** `focus`: whether focus was still in the row, so Retry may take it. */
  | { state: "failed"; focus: boolean }
  | { state: "done"; children: Children };

function DrillRow({
  row,
  rank,
  rankDigits,
  above,
  nested,
  gutter,
}: {
  row: ListRow;
  rank?: number;
  rankDigits: number;
  above: readonly NodeKind[];
  nested: boolean;
  gutter: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const panel = useId();
  const disclosure = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLLIElement>(null);
  const t = useTranslations("drill");
  const node = row.node && opensUnder(row.node.kind, above) ? row.node : undefined;
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const fetchChildren = async () => {
    if (!node) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoad({ state: "loading" });
    try {
      const response = await fetch(childrenUrl(node), { signal: controller.signal });
      if (!response.ok) throw new Error(`children ${response.status}`);
      const children = (await response.json()) as Children;
      if (!controller.signal.aborted) setLoad({ state: "done", children });
    } catch {
      if (controller.signal.aborted) return;
      setLoad({ state: "failed", focus: item.current?.contains(document.activeElement) ?? false });
    }
  };

  // The Retry button goes away once pressed, so focus returns to the row it belongs to.
  const retry = () => {
    disclosure.current?.focus();
    void fetchChildren();
  };

  const toggle = () => {
    setOpen(!open);
    if (open && load.state === "loading") {
      request.current?.abort();
      setLoad({ state: "idle" });
    }
    if (!open && (load.state === "idle" || load.state === "failed")) void fetchChildren();
  };

  return (
    <li ref={item}>
      <div className="flex items-center gap-1">
        {node ? (
          <button
            ref={disclosure}
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls={open ? panel : undefined}
            aria-label={t("toggle", { title: row.title })}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronRight
              aria-hidden="true"
              className={cn("size-4 transition-transform motion-reduce:transition-none", {
                "rotate-90": open,
              })}
            />
          </button>
        ) : (
          gutter && <span className="size-8 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <RowView row={row} rank={rank} rankDigits={rankDigits} />
        </div>
        {/* Mounted before loading starts: screen readers announce a status that changes. */}
        {node && <Spinner active={load.state === "loading"} className="mr-1" />}
      </div>
      {open && node && (
        <div
          id={panel}
          aria-busy={load.state === "loading"}
          className={cn(
            "ml-6 border-l pb-2 pl-8",
            // Only the outermost panel scrolls, so nested lists never trap the scroll in each other.
            !nested && "max-h-[min(32rem,70dvh)] overflow-y-auto",
          )}
        >
          {load.state === "loading" && <SkeletonGrid rows={3} variant="line" className="py-2" />}
          {load.state === "failed" && <Failed onRetry={retry} takeFocus={load.focus} />}
          {load.state === "done" && (
            <Opened result={load.children} above={[...above, node.kind]} under={row.title} />
          )}
        </div>
      )}
    </li>
  );
}

function Opened({
  result,
  above,
  under,
}: {
  result: Children;
  above: readonly NodeKind[];
  under: string;
}) {
  return (
    <>
      {result.note && <p className="py-2 text-sm text-muted-foreground">{result.note}</p>}
      {result.rows.length === 0 ? (
        result.empty && <p className="py-2 text-sm text-muted-foreground">{result.empty}</p>
      ) : (
        <DrillList
          rows={result.rows}
          numbered={false}
          above={above}
          nested
          limit={FIRST_CHILDREN}
          under={under}
        />
      )}
    </>
  );
}

function Failed({ onRetry, takeFocus }: { onRetry: () => void; takeFocus: boolean }) {
  const t = useTranslations("drill");
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) retry.current?.focus();
  }, [takeFocus]);
  return (
    <p className="flex items-center gap-3 py-2 text-sm text-muted-foreground">
      {t("failed")}
      <Button ref={retry} size="sm" variant="outline" onClick={onRetry}>
        {t("retry")}
      </Button>
    </p>
  );
}
