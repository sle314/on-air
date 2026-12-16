"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";

/** A list showing its first entries, with a button to show more each time. It holds about ten
 * entries and scrolls past them, moving down to the new entries so they are seen. */
export function MoreList({
  items,
  more,
  first = 10,
  step = 10,
}: {
  items: ReactNode[];
  more: string;
  first?: number;
  step?: number;
}) {
  const [shown, setShown] = useState(first);
  const [added, setAdded] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const lastSeen = added === null ? null : list.current?.children[added - 1];
    if (list.current && lastSeen instanceof HTMLElement) {
      list.current.scrollTo({ top: lastSeen.offsetTop, behavior: "smooth" });
    }
  }, [added]);
  return (
    <>
      <ol ref={list} className="relative max-h-64 space-y-1.5 overflow-y-auto pr-2">
        {items.slice(0, shown)}
      </ol>
      {items.length > shown && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
          onClick={() => {
            setAdded(shown);
            setShown(shown + step);
          }}
        >
          <Plus aria-hidden />
          {more}
        </Button>
      )}
    </>
  );
}
