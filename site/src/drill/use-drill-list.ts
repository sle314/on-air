import { useEffect, useId, useRef, useState } from "react";
import { childrenUrl } from "@/drill/child-request";
import type { Children } from "@/drill/children";
import { drillListView, openableNode, rowControlSelector } from "@/drill/drill-list.helpers";
import type { ListRow, NodeKind } from "@/list/rows";
import { useJsonLoad } from "@/shared/use-json-load";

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

export function useDrillRow(row: ListRow, above: readonly NodeKind[]) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const disclosure = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLLIElement>(null);
  const { load, start, reset } = useJsonLoad<Children>(() => item.current);
  const node = openableNode(row, above);

  const fetchChildren = () => {
    if (node) start(childrenUrl(node));
  };

  // The Retry button goes away once pressed, so focus returns to the row it belongs to.
  const retry = () => {
    disclosure.current?.focus();
    fetchChildren();
  };

  const toggle = () => {
    setOpen(!open);
    if (open && load.state === "loading") reset();
    if (!open && (load.state === "idle" || load.state === "failed")) fetchChildren();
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
    opened: load.state === "done" ? load.value : null,
    openedAbove: node ? [...above, node.kind] : above,
  };
}
