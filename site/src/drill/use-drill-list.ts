import { useEffect, useId, useRef, useState } from "react";
import { childrenUrl } from "@/drill/child-request";
import type { Children } from "@/drill/children";
import { drillListView, openableNode, rowControlSelector } from "@/drill/drill-list.helpers";
import type { ListRow, NodeKind } from "@/list/rows";

export function useDrillList({
  rows,
  start,
  numbered,
  above,
  limit,
}: {
  rows: ListRow[];
  start: number;
  numbered: boolean;
  above: readonly NodeKind[];
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // The button goes away once pressed, so focus moves on to the first row it revealed.
  useEffect(() => {
    if (all && limit !== undefined) {
      list.current?.querySelector<HTMLElement>(rowControlSelector(limit))?.focus();
    }
  }, [all, limit]);

  return {
    listRef: list,
    ...drillListView({ rows, start, numbered, above, limit, all }),
    showAll: () => setAll(true),
  };
}

type Load =
  | { state: "idle" | "loading" }
  /** `focus`: whether focus was still in the row, so Retry may take it. */
  | { state: "failed"; focus: boolean }
  | { state: "done"; children: Children };

export function useDrillRow(row: ListRow, above: readonly NodeKind[]) {
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const panel = useId();
  const disclosure = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLLIElement>(null);
  const node = openableNode(row, above);
  // No abort on unmount: leaving a page runs its cleanups but keeps it, hidden, to show on return.
  const request = useRef<AbortController | null>(null);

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

  return {
    itemRef: item,
    disclosureRef: disclosure,
    node,
    open,
    panelId: panel,
    controls: open ? panel : undefined,
    toggle,
    retry,
    loading: load.state === "loading",
    failed: load.state === "failed",
    retryTakesFocus: load.state === "failed" && load.focus,
    opened: load.state === "done" ? load.children : null,
    openedAbove: node ? [...above, node.kind] : above,
  };
}
